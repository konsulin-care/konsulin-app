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

// cacheTestUpstream counts requests per path and can force a status per path.
type cacheTestUpstream struct {
	server   *httptest.Server
	requests map[string]*int64
}

func newCacheTestUpstream(t *testing.T) *cacheTestUpstream {
	t.Helper()
	upstream := &cacheTestUpstream{requests: make(map[string]*int64)}
	upstream.server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		counter, ok := upstream.requests[r.URL.Path]
		if !ok {
			counter = new(int64)
			upstream.requests[r.URL.Path] = counter
		}
		atomic.AddInt64(counter, 1)

		if strings.HasPrefix(r.URL.Path, "/fhir/Questionnaire/") && r.Method == http.MethodPut {
			w.WriteHeader(http.StatusOK)
			_, _ = w.Write([]byte(`{"resourceType":"Questionnaire"}`))
			return
		}

		w.Header().Set("Content-Type", "application/fhir+json")
		w.Header().Set("Set-Cookie", "upstream=leak; Path=/")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"resourceType":"Questionnaire","id":"q1"}`))
	}))
	t.Cleanup(upstream.server.Close)
	return upstream
}

// count returns how many requests hit path.
func (u *cacheTestUpstream) count(path string) int64 {
	counter, ok := u.requests[path]
	if !ok {
		return 0
	}
	return atomic.LoadInt64(counter)
}

// newCachedProxyServer starts the proxy with the shared cache enabled.
func newCachedProxyServer(t *testing.T, upstream *cacheTestUpstream) string {
	t.Helper()
	proxy := NewBackendProxyHandler(BackendProxyOptions{
		BackendBaseURL: upstream.server.URL,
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

// doGet performs a GET with an identifying Authorization header.
func doGet(t *testing.T, proxyURL, path, authorization string) (*http.Response, string) {
	t.Helper()
	req, err := http.NewRequest(http.MethodGet, proxyURL+path, http.NoBody)
	if err != nil {
		t.Fatal(err)
	}
	if authorization != "" {
		req.Header.Set("Authorization", authorization)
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

func TestBackendProxyCache_sharedAcrossUsers(t *testing.T) {
	upstream := newCacheTestUpstream(t)
	proxyURL := newCachedProxyServer(t, upstream)

	firstResp, firstBody := doGet(t, proxyURL, "/proxy/fhir/Questionnaire?_count=10", "Bearer user-a")
	secondResp, secondBody := doGet(t, proxyURL, "/proxy/fhir/Questionnaire?_count=10", "Bearer user-b")

	if got := upstream.count("/fhir/Questionnaire"); got != 1 {
		t.Fatalf("expected 1 upstream request, got %d", got)
	}
	if firstResp.Header.Get("X-Cache") != "MISS" {
		t.Errorf("expected first X-Cache MISS, got %q", firstResp.Header.Get("X-Cache"))
	}
	if secondResp.Header.Get("X-Cache") != "HIT" {
		t.Errorf("expected second X-Cache HIT, got %q", secondResp.Header.Get("X-Cache"))
	}
	if firstBody != secondBody {
		t.Errorf("expected identical bodies, got %q and %q", firstBody, secondBody)
	}
	if cookies := secondResp.Cookies(); len(cookies) != 0 {
		t.Errorf("expected no Set-Cookie on cached response, got %v", cookies)
	}
}

// TestBackendProxyCache_setsNosniff verifies that both a cache MISS and a cache
// HIT response pin the content type with X-Content-Type-Options: nosniff.
func TestBackendProxyCache_setsNosniff(t *testing.T) {
	upstream := newCacheTestUpstream(t)
	proxyURL := newCachedProxyServer(t, upstream)

	missResp, _ := doGet(t, proxyURL, "/proxy/fhir/Questionnaire", "Bearer user-a")
	hitResp, _ := doGet(t, proxyURL, "/proxy/fhir/Questionnaire", "Bearer user-b")

	if got := missResp.Header.Get("X-Cache"); got != "MISS" {
		t.Fatalf("expected first X-Cache MISS, got %q", got)
	}
	if got := hitResp.Header.Get("X-Cache"); got != "HIT" {
		t.Fatalf("expected second X-Cache HIT, got %q", got)
	}
	for name, resp := range map[string]*http.Response{"MISS": missResp, "HIT": hitResp} {
		if got := resp.Header.Get("X-Content-Type-Options"); got != "nosniff" {
			t.Errorf("expected %s X-Content-Type-Options nosniff, got %q", name, got)
		}
	}
}

func TestBackendProxyCache_forwardsNonCacheable(t *testing.T) {
	upstream := newCacheTestUpstream(t)
	proxyURL := newCachedProxyServer(t, upstream)

	doGet(t, proxyURL, "/proxy/fhir/Slot", "Bearer user-a")
	doGet(t, proxyURL, "/proxy/fhir/Slot", "Bearer user-b")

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

	proxy := NewBackendProxyHandler(BackendProxyOptions{
		BackendBaseURL: upstream.URL,
		Cache:          proxycache.New(proxycache.Options{MaxEntries: 100}),
	})
	srv := httptest.NewServer(proxy)
	t.Cleanup(srv.Close)

	for i := 0; i < 2; i++ {
		resp, _ := doGet(t, srv.URL, "/proxy/fhir/Questionnaire", "Bearer user-a")
		if resp.StatusCode != http.StatusInternalServerError {
			t.Errorf("expected 500, got %d", resp.StatusCode)
		}
	}

	if got := atomic.LoadInt64(&calls); got != 2 {
		t.Fatalf("expected non-200 to reach upstream twice, got %d", got)
	}
}

func TestBackendProxyCache_putInvalidatesType(t *testing.T) {
	upstream := newCacheTestUpstream(t)
	proxyURL := newCachedProxyServer(t, upstream)

	doGet(t, proxyURL, "/proxy/fhir/Questionnaire", "Bearer user-a")

	req, err := http.NewRequest(http.MethodPut, proxyURL+"/proxy/fhir/Questionnaire/q1", strings.NewReader(`{"resourceType":"Questionnaire"}`))
	if err != nil {
		t.Fatal(err)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected PUT 200, got %d", resp.StatusCode)
	}

	doGet(t, proxyURL, "/proxy/fhir/Questionnaire", "Bearer user-a")

	if got := upstream.count("/fhir/Questionnaire"); got != 2 {
		t.Fatalf("expected GET after PUT to reach upstream, total GETs %d", got)
	}
}

// doPost sends body to path and returns the upstream response status.
func doPost(t *testing.T, proxyURL, path, body string) int {
	t.Helper()
	req, err := http.NewRequest(http.MethodPost, proxyURL+path, strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/fhir+json")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	_, _ = io.Copy(io.Discard, resp.Body)
	return resp.StatusCode
}

const readOnlyBatchBody = `{"resourceType":"Bundle","type":"batch","entry":[` +
	`{"request":{"method":"GET","url":"Questionnaire"}}]}`

const transactionBatchBody = `{"resourceType":"Bundle","type":"transaction","entry":[` +
	`{"request":{"method":"PUT","url":"Questionnaire/q1"}}]}`

func TestBackendProxyCache_readOnlyBatchKeepsCache(t *testing.T) {
	upstream := newCacheTestUpstream(t)
	proxyURL := newCachedProxyServer(t, upstream)

	doGet(t, proxyURL, "/proxy/fhir/Questionnaire", "Bearer user-a")
	if status := doPost(t, proxyURL, "/proxy/fhir", readOnlyBatchBody); status != http.StatusOK {
		t.Fatalf("expected batch POST 200, got %d", status)
	}

	_, _ = doGet(t, proxyURL, "/proxy/fhir/Questionnaire", "Bearer user-a")

	if got := upstream.count("/fhir/Questionnaire"); got != 1 {
		t.Fatalf("expected read-only batch to keep the cache, total GETs %d", got)
	}
}

func TestBackendProxyCache_transactionInvalidatesAll(t *testing.T) {
	upstream := newCacheTestUpstream(t)
	proxyURL := newCachedProxyServer(t, upstream)

	doGet(t, proxyURL, "/proxy/fhir/Questionnaire", "Bearer user-a")
	if status := doPost(t, proxyURL, "/proxy/fhir", transactionBatchBody); status != http.StatusOK {
		t.Fatalf("expected transaction POST 200, got %d", status)
	}

	doGet(t, proxyURL, "/proxy/fhir/Questionnaire", "Bearer user-a")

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

	proxy := NewBackendProxyHandler(BackendProxyOptions{
		BackendBaseURL: upstream.URL,
		Cache:          proxycache.New(proxycache.Options{MaxEntries: 100}),
	})
	srv := httptest.NewServer(proxy)
	t.Cleanup(srv.Close)

	if status := doPost(t, srv.URL, "/proxy/fhir", readOnlyBatchBody); status != http.StatusOK {
		t.Fatalf("expected batch POST 200, got %d", status)
	}
	if received != readOnlyBatchBody {
		t.Fatalf("expected upstream to receive the full body, got %q", received)
	}
}
