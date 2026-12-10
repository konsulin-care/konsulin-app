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
// Public catalog entries are anonymous-only because the backend projects FHIR
// data per identity (Practitioner resources are reduced to public fields for
// non-owners), so such a response must never be stored in, or served from, the
// shared cache. Aggregate counts are exempt: they carry no resources and no
// identity, so they are shared with every session.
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

// serveCacheableGetFor serves r from the shared cache when it is cacheable and
// reports whether the response was written.
//
// Aggregate count queries are shared with every session: their payload is a
// Bundle with a total and no resources. Every other cacheable read stays
// anonymous-only, because the backend projects catalog data per identity
// (Practitioner fields differ for owners) and such a response must never be
// stored in or served from the shared cache.
func serveCacheableGetFor(w http.ResponseWriter, r *http.Request, targetURL, backendPath string, opts BackendProxyOptions) bool {
	if opts.Cache == nil {
		return false
	}
	class, cacheable := proxycache.Classify(r.Method, backendPath, r.URL.RawQuery)
	if !cacheable {
		return false
	}
	if class != proxycache.ClassAggregateCount && requestHasSessionIdentity(r, opts) {
		slog.Debug("backend proxy: authenticated request bypasses shared cache", "path", backendPath)
		return false
	}
	serveCacheableGet(w, r, targetURL, backendPath, class, opts)
	return true
}
