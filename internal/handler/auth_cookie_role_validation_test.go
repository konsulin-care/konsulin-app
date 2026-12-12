package handler

import (
	"net/http"
	"testing"
)

// testJWTResearcherOnly is a fixed JWT with payload
// {"sub":"test-user","exp":9999999999,"st-role":{"v":["Researcher"]}} — the
// session of an account invited through the research API.
const testJWTResearcherOnly = "eyJhbGciOiAiUlMyNTYiLCAidHlwIjogIkpXVCJ9.eyJzdWIiOiJ0ZXN0LXVzZXIiLCJleHAiOjk5OTk5OTk5OTksInN0LXJvbGUiOnsidiI6WyJSZXNlYXJjaGVyIl19fQ.ZmFrZS1zaWc="

func TestPostAuthCookie_ungrantedRoleFallsBackToTokenRole(t *testing.T) {
	t.Parallel()
	tests := []struct {
		name     string
		body     string
		wantRole string
	}{
		{
			name:     "rejects a posted Patient role the account does not hold",
			body:     `{"userId":"u1","role_name":"Patient","roles":["Researcher"],"fhirId":"f1"}`,
			wantRole: "Researcher",
		},
		{
			name:     "accepts a posted Researcher role",
			body:     `{"userId":"u1","role_name":"Researcher","roles":["Researcher"],"fhirId":"f1"}`,
			wantRole: "Researcher",
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			srv := newAuthCookieServer(t)
			t.Cleanup(srv.Close)

			resp := mustPost(t, srv, "/auth/cookie", tc.body, &http.Cookie{
				Name:  "sAccessToken",
				Value: testJWTResearcherOnly,
			})
			if resp.StatusCode != http.StatusOK {
				t.Fatalf("expected 200, got %d", resp.StatusCode)
			}

			authCookie := findCookie(resp, "auth")
			if authCookie == nil {
				t.Fatal("expected auth cookie")
			}
			sess := extractSessionFromCookie(t, authCookie)
			if sess.Role != tc.wantRole {
				t.Errorf("expected Role %q, got %q", tc.wantRole, sess.Role)
			}
			if len(sess.Roles) != 1 || sess.Roles[0] != "Researcher" {
				t.Errorf("expected Roles [Researcher], got %v", sess.Roles)
			}
		})
	}
}
