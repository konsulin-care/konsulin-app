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
// upstream markup on a cache MISS nor on a cache HIT.
func TestCachedProxy_sanitizesHtmlContentType(t *testing.T) {
	upstream := newContentTypeUpstream(t, "text/html; charset=utf-8")
	proxy := NewBackendProxyHandler(BackendProxyOptions{
		BackendBaseURL: upstream.URL,
		Cache:          proxycache.New(proxycache.Options{MaxEntries: 100}),
	})
	srv := httptest.NewServer(proxy)
	t.Cleanup(srv.Close)

	for _, wantCache := range []string{"MISS", "HIT"} {
		resp, _ := doGet(t, srv.URL, "/proxy/fhir/Questionnaire", "Bearer user-a")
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
