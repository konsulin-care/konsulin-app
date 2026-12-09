package handler

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/konsulin-care/konsulin-app/internal/proxycache"
)

// The test upstream answers with a body that names the identity it saw, so a
// test can prove which response actually reached the client.
const (
	anonymousBody = `{"resourceType":"Questionnaire","id":"q1","identity":"anonymous"}`
	ownerBody     = `{"resourceType":"Questionnaire","id":"q1","identity":"owner"}`
)

// cacheTestUpstream counts requests per path and serves identity-dependent
// bodies.
type cacheTestUpstream struct {
	server   *httptest.Server
	requests map[string]*int64
}

func newCacheTestUpstream(t *testing.T) *cacheTestUpstream {
	t.Helper()
	upstream := &cacheTestUpstream{requests: make(map[string]*int64)}
	upstream.server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if upstream.requests[r.URL.Path] == nil {
			upstream.requests[r.URL.Path] = new(int64)
		}
		atomic.AddInt64(upstream.requests[r.URL.Path], 1)

		if strings.HasPrefix(r.URL.Path, "/fhir/Questionnaire/") && r.Method == http.MethodPut {
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{"resourceType":"Questionnaire"}`))
			return
		}

		w.Header().Set("Content-Type", "application/fhir+json")
		w.Header().Set("Set-Cookie", "upstream=leak; Path=/")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(upstreamBody(r)))
	}))
	t.Cleanup(upstream.server.Close)
	return upstream
}

// upstreamBody returns the body for r: owned data when the request carries an
// Authorization header or a session cookie, public data otherwise.
func upstreamBody(r *http.Request) string {
	if r.Header.Get("Authorization") != "" {
		return ownerBody
	}
	for _, name := range []string{"sAccessToken", "superadmin_key"} {
		if c, err := r.Cookie(name); err == nil && c.Value != "" {
			return ownerBody
		}
	}
	return anonymousBody
}

// count returns how many requests hit path.
func (u *cacheTestUpstream) count(path string) int64 {
	if counter, ok := u.requests[path]; ok {
		return atomic.LoadInt64(counter)
	}
	return 0
}

// newCachedProxyServer starts the proxy with the shared cache enabled, using the
// production cookie names so session credentials are recognised.
func newCachedProxyServer(t *testing.T, upstreamURL string) string {
	t.Helper()
	proxy := NewBackendProxyHandler(BackendProxyOptions{
		BackendBaseURL:          upstreamURL,
		AccessCookieName:        "sAccessToken",
		SuperadminKeyCookieName: "superadmin_key",
		Cache: proxycache.New(proxycache.Options{
			MaxEntries:    100,
			MaxEntryBytes: 1 << 20,
			MaxTotalBytes: 1 << 20,
		}),
	})
	srv := httptest.NewServer(proxy)
	t.Cleanup(srv.Close)
	return srv.URL
}

// doRequest sends a proxy GET with an optional Authorization header and one
// optional "name=value" cookie, returning the response with its body.
func doRequest(t *testing.T, proxyURL, path, authorization, cookie string) (*http.Response, string) {
	t.Helper()
	req, err := http.NewRequest(http.MethodGet, proxyURL+path, http.NoBody)
	if err != nil {
		t.Fatal(err)
	}
	if authorization != "" {
		req.Header.Set("Authorization", authorization)
	}
	if cookie != "" {
		req.Header.Set("Cookie", cookie)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatal(err)
	}
	return resp, string(body)
}

// doGet performs an anonymous proxy GET.
func doGet(t *testing.T, proxyURL, path string) (*http.Response, string) {
	t.Helper()
	return doRequest(t, proxyURL, path, "", "")
}

// doWrite sends body to path with the given method and an identifying
// Authorization header, returning the upstream status. Writes stay authenticated
// so the tests prove authenticated writes still invalidate the cache.
func doWrite(t *testing.T, method, proxyURL, path, body, authorization string) int {
	t.Helper()
	req, err := http.NewRequest(method, proxyURL+path, strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/fhir+json")
	if authorization != "" {
		req.Header.Set("Authorization", authorization)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	_, _ = io.Copy(io.Discard, resp.Body)
	return resp.StatusCode
}

// TestBackendProxyCache_anonymousGetIsCached verifies anonymous public catalog
// requests still share one cached response, never leak upstream cookies, and pin
// the content type on both the MISS and the HIT.
func TestBackendProxyCache_anonymousGetIsCached(t *testing.T) {
	upstream := newCacheTestUpstream(t)
	proxyURL := newCachedProxyServer(t, upstream.server.URL)

	firstResp, firstBody := doGet(t, proxyURL, "/proxy/fhir/Questionnaire?_count=10")
	secondResp, secondBody := doGet(t, proxyURL, "/proxy/fhir/Questionnaire?_count=10")

	if got := upstream.count("/fhir/Questionnaire"); got != 1 {
		t.Fatalf("expected 1 upstream request, got %d", got)
	}
	if got := firstResp.Header.Get("X-Cache"); got != "MISS" {
		t.Errorf("expected first X-Cache MISS, got %q", got)
	}
	if got := secondResp.Header.Get("X-Cache"); got != "HIT" {
		t.Errorf("expected second X-Cache HIT, got %q", got)
	}
	if firstBody != anonymousBody || secondBody != anonymousBody {
		t.Errorf("expected the anonymous body twice, got %q and %q", firstBody, secondBody)
	}
	if cookies := secondResp.Cookies(); len(cookies) != 0 {
		t.Errorf("expected no Set-Cookie on cached response, got %v", cookies)
	}
	for name, resp := range map[string]*http.Response{"MISS": firstResp, "HIT": secondResp} {
		if got := resp.Header.Get("X-Content-Type-Options"); got != "nosniff" {
			t.Errorf("expected %s X-Content-Type-Options nosniff, got %q", name, got)
		}
	}
}

func TestBackendProxyCache_forwardsNonCacheable(t *testing.T) {
	upstream := newCacheTestUpstream(t)
	proxyURL := newCachedProxyServer(t, upstream.server.URL)

	doGet(t, proxyURL, "/proxy/fhir/Slot")
	doGet(t, proxyURL, "/proxy/fhir/Slot")

	if got := upstream.count("/fhir/Slot"); got != 2 {
		t.Fatalf("expected non-cacheable path to reach upstream twice, got %d", got)
	}
}

func TestBackendProxyCache_non200NotStored(t *testing.T) {
	var calls int64
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt64(&calls, 1)
		w.WriteHeader(http.StatusInternalServerError)
		_, _ = w.Write([]byte(`{"error":"boom"}`))
	}))
	t.Cleanup(upstream.Close)
	proxyURL := newCachedProxyServer(t, upstream.URL)

	for i := 0; i < 2; i++ {
		resp, _ := doGet(t, proxyURL, "/proxy/fhir/Questionnaire")
		if resp.StatusCode != http.StatusInternalServerError {
			t.Errorf("expected 500, got %d", resp.StatusCode)
		}
	}

	if got := atomic.LoadInt64(&calls); got != 2 {
		t.Fatalf("expected non-200 to reach upstream twice, got %d", got)
	}
}

// TestBackendProxyCache_putInvalidatesType verifies an authenticated write still
// invalidates the anonymously populated entry for its resource type.
func TestBackendProxyCache_putInvalidatesType(t *testing.T) {
	upstream := newCacheTestUpstream(t)
	proxyURL := newCachedProxyServer(t, upstream.server.URL)

	doGet(t, proxyURL, "/proxy/fhir/Questionnaire")

	if status := doWrite(t, http.MethodPut, proxyURL, "/proxy/fhir/Questionnaire/q1",
		`{"resourceType":"Questionnaire"}`, "Bearer owner"); status != http.StatusOK {
		t.Fatalf("expected PUT 200, got %d", status)
	}

	doGet(t, proxyURL, "/proxy/fhir/Questionnaire")

	if got := upstream.count("/fhir/Questionnaire"); got != 2 {
		t.Fatalf("expected GET after PUT to reach upstream, total GETs %d", got)
	}
}

const readOnlyBatchBody = `{"resourceType":"Bundle","type":"batch","entry":[` +
	`{"request":{"method":"GET","url":"Questionnaire"}}]}`

const transactionBatchBody = `{"resourceType":"Bundle","type":"transaction","entry":[` +
	`{"request":{"method":"PUT","url":"Questionnaire/q1"}}]}`

func TestBackendProxyCache_readOnlyBatchKeepsCache(t *testing.T) {
	upstream := newCacheTestUpstream(t)
	proxyURL := newCachedProxyServer(t, upstream.server.URL)

	doGet(t, proxyURL, "/proxy/fhir/Questionnaire")
	if status := doWrite(t, http.MethodPost, proxyURL, "/proxy/fhir", readOnlyBatchBody, "Bearer owner"); status != http.StatusOK {
		t.Fatalf("expected batch POST 200, got %d", status)
	}

	doGet(t, proxyURL, "/proxy/fhir/Questionnaire")

	if got := upstream.count("/fhir/Questionnaire"); got != 1 {
		t.Fatalf("expected read-only batch to keep the cache, total GETs %d", got)
	}
}

func TestBackendProxyCache_transactionInvalidatesAll(t *testing.T) {
	upstream := newCacheTestUpstream(t)
	proxyURL := newCachedProxyServer(t, upstream.server.URL)

	doGet(t, proxyURL, "/proxy/fhir/Questionnaire")
	if status := doWrite(t, http.MethodPost, proxyURL, "/proxy/fhir", transactionBatchBody, "Bearer owner"); status != http.StatusOK {
		t.Fatalf("expected transaction POST 200, got %d", status)
	}

	doGet(t, proxyURL, "/proxy/fhir/Questionnaire")

	if got := upstream.count("/fhir/Questionnaire"); got != 2 {
		t.Fatalf("expected transaction POST to clear the cache, total GETs %d", got)
	}
}

func TestBackendProxyCache_batchBodyForwarded(t *testing.T) {
	var received string
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, err := io.ReadAll(r.Body)
		if err != nil {
			t.Errorf("failed to read upstream body: %v", err)
		}
		received = string(body)
		w.Header().Set("Content-Type", "application/fhir+json")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"resourceType":"Bundle","type":"batch-response"}`))
	}))
	t.Cleanup(upstream.Close)
	proxyURL := newCachedProxyServer(t, upstream.URL)

	if status := doWrite(t, http.MethodPost, proxyURL, "/proxy/fhir", readOnlyBatchBody, ""); status != http.StatusOK {
		t.Fatalf("expected batch POST 200, got %d", status)
	}
	if received != readOnlyBatchBody {
		t.Fatalf("expected upstream to receive the full body, got %q", received)
	}
}
