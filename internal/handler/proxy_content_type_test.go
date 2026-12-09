package handler

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/konsulin-care/konsulin-app/internal/proxycache"
)

// newContentTypeUpstream starts an upstream that answers 200 with contentType.
// The catalog resource path keeps the response cacheable, so the same upstream
// serves both the cached and the non-cached proxy paths.
func newContentTypeUpstream(t *testing.T, contentType string) *httptest.Server {
	t.Helper()
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", contentType)
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"resourceType":"Questionnaire"}`))
	}))
	t.Cleanup(upstream.Close)
	return upstream
}

// TestCachedProxy_sanitizesHtmlContentType verifies an upstream HTML type never
// reaches the browser from the cache path. The cached write downgrades it to an
// opaque binary type, so the same-origin proxy cannot be abused to render
// upstream markup on a cache MISS nor on a cache HIT. The requests are anonymous
// because the shared cache is anonymous-only.
func TestCachedProxy_sanitizesHtmlContentType(t *testing.T) {
	upstream := newContentTypeUpstream(t, "text/html; charset=utf-8")
	proxy := NewBackendProxyHandler(BackendProxyOptions{
		BackendBaseURL: upstream.URL,
		Cache:          proxycache.New(proxycache.Options{MaxEntries: 100}),
	})
	srv := httptest.NewServer(proxy)
	t.Cleanup(srv.Close)

	for _, wantCache := range []string{"MISS", "HIT"} {
		resp, _ := doGet(t, srv.URL, "/proxy/fhir/Questionnaire")
		if got := resp.Header.Get("X-Cache"); got != wantCache {
			t.Fatalf("expected X-Cache %s, got %q", wantCache, got)
		}
		if got := resp.Header.Get("Content-Type"); got != opaqueContentType {
			t.Errorf("expected %s Content-Type %q, got %q", wantCache, opaqueContentType, got)
		}
		if got := resp.Header.Get("X-Content-Type-Options"); got != "nosniff" {
			t.Errorf("expected %s X-Content-Type-Options nosniff, got %q", wantCache, got)
		}
	}
}

// doNonCachedGet sends a GET through a proxy built without the shared cache, so
// the request takes the forwardAndWrite path, and returns its response.
func doNonCachedGet(t *testing.T, upstreamURL, path string) *http.Response {
	t.Helper()
	proxy := NewBackendProxyHandler(BackendProxyOptions{BackendBaseURL: upstreamURL})
	srv := httptest.NewServer(proxy)
	t.Cleanup(srv.Close)

	resp, _ := doGet(t, srv.URL, path)
	return resp
}

// TestNonCachedProxy_sanitizesHtmlContentType verifies the non-cached write path
// downgrades an upstream HTML type and pins it with nosniff.
func TestNonCachedProxy_sanitizesHtmlContentType(t *testing.T) {
	upstream := newContentTypeUpstream(t, "text/html; charset=utf-8")
	resp := doNonCachedGet(t, upstream.URL, "/proxy/fhir/Questionnaire")

	if got := resp.Header.Get("Content-Type"); got != opaqueContentType {
		t.Errorf("expected Content-Type %q, got %q", opaqueContentType, got)
	}
	if got := resp.Header.Get("X-Content-Type-Options"); got != "nosniff" {
		t.Errorf("expected X-Content-Type-Options nosniff, got %q", got)
	}
}

// TestNonCachedProxy_keepsJsonContentType verifies a FHIR JSON type passes
// through the non-cached write path unchanged.
func TestNonCachedProxy_keepsJsonContentType(t *testing.T) {
	upstream := newContentTypeUpstream(t, "application/fhir+json")
	resp := doNonCachedGet(t, upstream.URL, "/proxy/fhir/Questionnaire")

	if got := resp.Header.Get("Content-Type"); got != "application/fhir+json" {
		t.Errorf("expected Content-Type application/fhir+json, got %q", got)
	}
}
