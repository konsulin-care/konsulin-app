package handler

import (
	"log/slog"
	"net/http"
	"strings"

	"github.com/konsulin-care/konsulin-app/internal/proxycache"
)

// defaultAccessCookieName mirrors the SuperTokens access token cookie the proxy
// injects as a Bearer header when AccessCookieName is empty.
const defaultAccessCookieName = "sAccessToken"

// requestHasSessionIdentity reports whether r carries a credential the backend
// resolves to a session identity: an Authorization header, the access token
// cookie, or the superadmin API-key cookie. See setAuthorizationFromRequest and
// injectSuperadminKeyFromCookie for how each credential reaches the backend.
//
// The shared proxy cache is anonymous-only because the backend projects FHIR
// data per identity (Practitioner resources are reduced to public fields for
// non-owners), so a response produced for a session must never be stored in, or
// served from, the shared cache.
//
// Empty cookie values count as anonymous: the proxy ignores them when it injects
// credentials, so the backend sees the request as unauthenticated.
func requestHasSessionIdentity(r *http.Request, opts BackendProxyOptions) bool {
	if strings.TrimSpace(r.Header.Get("Authorization")) != "" {
		return true
	}
	accessCookieName := opts.AccessCookieName
	if accessCookieName == "" {
		accessCookieName = defaultAccessCookieName
	}
	return hasCookieValue(r, accessCookieName) || hasCookieValue(r, opts.SuperadminKeyCookieName)
}

// hasCookieValue reports whether r carries the named cookie with a non-empty
// value. An empty cookieName never matches.
func hasCookieValue(r *http.Request, cookieName string) bool {
	if cookieName == "" {
		return false
	}
	c, err := r.Cookie(cookieName)
	return err == nil && c.Value != ""
}

// serveAnonymousCacheableGet serves r from the shared cache when it is a
// cacheable anonymous GET and reports whether the response was written. Requests
// with a session identity always fall through to the backend: their responses
// are identity-dependent (Practitioner projections) and must never be stored in
// or served from the shared cache.
func serveAnonymousCacheableGet(w http.ResponseWriter, r *http.Request, targetURL, backendPath string, opts BackendProxyOptions) bool {
	if opts.Cache == nil {
		return false
	}
	resourceType, cacheable := proxycache.Cacheable(r.Method, backendPath, r.URL.RawQuery)
	if !cacheable {
		return false
	}
	if requestHasSessionIdentity(r, opts) {
		slog.Debug("backend proxy: authenticated request bypasses shared cache", "path", backendPath)
		return false
	}
	serveCacheableGet(w, r, targetURL, backendPath, resourceType, opts)
	return true
}
