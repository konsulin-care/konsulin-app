package handler

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

// identityProbe builds a proxy GET request carrying the given credentials. An
// empty header value adds no Authorization header and an empty cookie name adds
// no cookie.
func identityProbe(header, cookieName, cookieValue string) *http.Request {
	r := httptest.NewRequest(http.MethodGet, "/proxy/fhir/Questionnaire", http.NoBody)
	if header != "" {
		r.Header.Set("Authorization", header)
	}
	if cookieName != "" {
		r.AddCookie(&http.Cookie{Name: cookieName, Value: cookieValue})
	}
	return r
}

// TestRequestHasSessionIdentity verifies only requests without session
// credentials count as anonymous. The shared proxy cache is anonymous-only
// because the backend projects identity-dependent Practitioner fields.
func TestRequestHasSessionIdentity(t *testing.T) {
	opts := BackendProxyOptions{
		AccessCookieName:        "sAccessToken",
		SuperadminKeyCookieName: "superadmin_key",
	}

	cases := []struct {
		name string
		req  *http.Request
		opts BackendProxyOptions
		want bool
	}{
		{name: "bare request", req: identityProbe("", "", ""), opts: opts, want: false},
		{name: "unrelated cookie", req: identityProbe("", "theme", "dark"), opts: opts, want: false},
		{name: "authorization header", req: identityProbe("Bearer token", "", ""), opts: opts, want: true},
		{name: "blank authorization header", req: identityProbe("   ", "", ""), opts: opts, want: false},
		{name: "access cookie", req: identityProbe("", "sAccessToken", "token"), opts: opts, want: true},
		{name: "empty access cookie", req: identityProbe("", "sAccessToken", ""), opts: opts, want: false},
		{name: "superadmin cookie", req: identityProbe("", "superadmin_key", "key"), opts: opts, want: true},
		{name: "empty superadmin cookie", req: identityProbe("", "superadmin_key", ""), opts: opts, want: false},
		{
			name: "default access cookie name",
			req:  identityProbe("", "sAccessToken", "token"),
			opts: BackendProxyOptions{},
			want: true,
		},
		{
			name: "unconfigured superadmin cookie",
			req:  identityProbe("", "superadmin_key", "key"),
			opts: BackendProxyOptions{AccessCookieName: "sAccessToken"},
			want: false,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := requestHasSessionIdentity(tc.req, tc.opts); got != tc.want {
				t.Errorf("requestHasSessionIdentity() = %v, want %v", got, tc.want)
			}
		})
	}
}

// TestBackendProxyCache_authenticatedGetBypassesCache verifies a request with
// any session credential reaches the backend every time and stores nothing.
func TestBackendProxyCache_authenticatedGetBypassesCache(t *testing.T) {
	cases := []struct {
		name          string
		authorization string
		cookie        string
	}{
		{name: "authorization header", authorization: "Bearer owner"},
		{name: "access cookie", cookie: "sAccessToken=owner-token"},
		{name: "superadmin cookie", cookie: "superadmin_key=owner-key"},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			assertAuthenticatedGetBypassesCache(t, tc.authorization, tc.cookie)
		})
	}
}

// assertAuthenticatedGetBypassesCache asserts that two identical authenticated
// GETs both reach the upstream, never advertise a cache status, and leave the
// shared cache empty for the following anonymous request.
func assertAuthenticatedGetBypassesCache(t *testing.T, authorization, cookie string) {
	t.Helper()
	upstream := newCacheTestUpstream(t)
	proxyURL := newCachedProxyServer(t, upstream.server.URL)
	const path = "/proxy/fhir/Questionnaire?_count=10"

	for i := 0; i < 2; i++ {
		resp, body := doRequest(t, proxyURL, path, authorization, cookie)
		if got := resp.Header.Get("X-Cache"); got != "" {
			t.Errorf("request %d: expected no X-Cache on authenticated response, got %q", i, got)
		}
		if body != ownerBody {
			t.Errorf("request %d: expected owner body, got %q", i, body)
		}
	}
	if got := upstream.count("/fhir/Questionnaire"); got != 2 {
		t.Fatalf("expected authenticated GETs to reach upstream twice, got %d", got)
	}

	anonResp, anonBody := doGet(t, proxyURL, path)
	if got := anonResp.Header.Get("X-Cache"); got != "MISS" {
		t.Fatalf("expected authenticated requests to store nothing, got anon X-Cache %q", got)
	}
	if anonBody != anonymousBody {
		t.Errorf("expected anonymous body for anonymous request, got %q", anonBody)
	}
}

// countUpstreamCalls returns how many requests of a scenario must reach the
// upstream, i.e. every request that is not served from the cache.
func countUpstreamCalls(wantCache []string) int {
	calls := 0
	for _, want := range wantCache {
		if want != "HIT" {
			calls++
		}
	}
	return calls
}

// TestBackendProxyCache_identitiesNeverShareCacheEntries verifies cached entries
// never cross identities in either direction: the shared cache only ever holds
// anonymous public catalog responses.
func TestBackendProxyCache_identitiesNeverShareCacheEntries(t *testing.T) {
	cases := []struct {
		name          string
		authorization []string
		wantCache     []string
		wantBodies    []string
	}{
		{
			name:          "authenticated not served from anonymous entry",
			authorization: []string{"", "Bearer owner"},
			wantCache:     []string{"MISS", ""},
			wantBodies:    []string{anonymousBody, ownerBody},
		},
		{
			name:          "anonymous not served from authenticated response",
			authorization: []string{"Bearer owner", "", ""},
			wantCache:     []string{"", "MISS", "HIT"},
			wantBodies:    []string{ownerBody, anonymousBody, anonymousBody},
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			upstream := newCacheTestUpstream(t)
			proxyURL := newCachedProxyServer(t, upstream.server.URL)
			const path = "/proxy/fhir/Questionnaire?_count=10"

			for i, authorization := range tc.authorization {
				resp, body := doRequest(t, proxyURL, path, authorization, "")
				if got := resp.Header.Get("X-Cache"); got != tc.wantCache[i] {
					t.Errorf("request %d: X-Cache = %q, want %q", i, got, tc.wantCache[i])
				}
				if body != tc.wantBodies[i] {
					t.Errorf("request %d: body = %q, want %q", i, body, tc.wantBodies[i])
				}
			}
			if got, want := upstream.count("/fhir/Questionnaire"), int64(countUpstreamCalls(tc.wantCache)); got != want {
				t.Fatalf("upstream calls = %d, want %d", got, want)
			}
		})
	}
}

// countPath is an identity-free aggregate count query: the query shape the
// researcher dashboard fires and the BFF may share across sessions.
const countPath = "/proxy/fhir/QuestionnaireResponse?_tag=http%3A%2F%2Fkonsulin.care%2Ffhir%2FCodeSystem%2Fresearch-batch%7Cbatch-4&status=completed&_summary=count"

// TestBackendProxyCache_authenticatedCountIsShared verifies an authenticated
// aggregate count is stored on the first call and served to the next caller,
// because a count Bundle carries no resources and no identity.
func TestBackendProxyCache_authenticatedCountIsShared(t *testing.T) {
	upstream := newCacheTestUpstream(t)
	proxyURL := newCachedProxyServer(t, upstream.server.URL)

	firstResp, _ := doRequest(t, proxyURL, countPath, "Bearer researcher-a", "")
	secondResp, _ := doRequest(t, proxyURL, countPath, "Bearer researcher-b", "")

	if got := firstResp.Header.Get("X-Cache"); got != "MISS" {
		t.Fatalf("expected first count X-Cache MISS, got %q", got)
	}
	if got := secondResp.Header.Get("X-Cache"); got != "HIT" {
		t.Fatalf("expected second count X-Cache HIT across sessions, got %q", got)
	}
	if got := upstream.count("/fhir/QuestionnaireResponse"); got != 1 {
		t.Fatalf("expected one upstream count request, got %d", got)
	}
}

// TestBackendProxyCache_authenticatedCatalogStillBypasses verifies the
// anonymous-only rule still holds for public catalog reads, whose bodies are
// projected per identity.
func TestBackendProxyCache_authenticatedCatalogStillBypasses(t *testing.T) {
	upstream := newCacheTestUpstream(t)
	proxyURL := newCachedProxyServer(t, upstream.server.URL)
	const path = "/proxy/fhir/ResearchStudy?_tag=research"

	for i := 0; i < 2; i++ {
		resp, body := doRequest(t, proxyURL, path, "Bearer researcher", "")
		if got := resp.Header.Get("X-Cache"); got != "" {
			t.Errorf("request %d: expected no X-Cache on authenticated catalog read, got %q", i, got)
		}
		if body != ownerBody {
			t.Errorf("request %d: expected owner body, got %q", i, body)
		}
	}
	if got := upstream.count("/fhir/ResearchStudy"); got != 2 {
		t.Fatalf("expected 2 upstream catalog requests, got %d", got)
	}
}

// TestBackendProxyCache_identityCountNotStored verifies a count query carrying
// an identity param is never cached, so per-person totals cannot leak.
func TestBackendProxyCache_identityCountNotStored(t *testing.T) {
	upstream := newCacheTestUpstream(t)
	proxyURL := newCachedProxyServer(t, upstream.server.URL)
	const path = "/proxy/fhir/QuestionnaireResponse?_summary=count&subject=Patient%2Fabc"

	for i := 0; i < 2; i++ {
		resp, _ := doRequest(t, proxyURL, path, "Bearer researcher", "")
		if got := resp.Header.Get("X-Cache"); got != "" {
			t.Errorf("request %d: expected no X-Cache for an identity count, got %q", i, got)
		}
	}
	if got := upstream.count("/fhir/QuestionnaireResponse"); got != 2 {
		t.Fatalf("expected 2 upstream identity count requests, got %d", got)
	}
}
