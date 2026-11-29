package handler

import (
	"mime"
	"strings"
)

// opaqueContentType is the response media type used when an upstream value is
// not safe to serve from the same origin as the app shell.
const opaqueContentType = "application/octet-stream"

// safeResponseContentType maps an upstream Content-Type onto a media type that
// is safe to echo back to the browser.
//
// JSON, plain text and octet-stream families pass through (base type lowercased,
// parameters preserved). Every other type — notably text/html and XML — is
// downgraded to application/octet-stream so the browser never renders proxied
// upstream markup on the app origin. An empty or unparsable value returns the
// empty string, which callers treat as "leave Content-Type unset".
//
// @param raw - the upstream Content-Type header value.
// @returns the sanitised header value, or "" when the input is unusable.
func safeResponseContentType(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return ""
	}

	mediaType, params, err := mime.ParseMediaType(trimmed)
	if err != nil {
		return ""
	}

	lowered := strings.ToLower(mediaType)
	if !isSafeMediaType(lowered) {
		return opaqueContentType
	}
	return mime.FormatMediaType(lowered, params)
}

// isSafeMediaType reports whether a lowercased media type may be forwarded to
// the browser unchanged by safeResponseContentType.
//
// @param mediaType - lowercased media type without parameters.
// @returns true when the type is JSON, plain text or opaque binary.
func isSafeMediaType(mediaType string) bool {
	switch mediaType {
	case "application/json", "application/fhir+json", "text/plain", opaqueContentType:
		return true
	default:
		return strings.HasSuffix(mediaType, "+json")
	}
}
