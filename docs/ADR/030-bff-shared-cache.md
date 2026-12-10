---
title: BFF Shared Cache
description: A 24h in-memory cache in the Go BFF for guest-readable public catalog GETs
status: accepted
date: 2026-11-24
---

# Context

Public catalog queries are repeated by every respondent: Questionnaires,
ResearchStudies, clinics, and counts. Each request travels through the BFF to
the FHIR server and loads it again, even though the data rarely changes and is
identical for every identity including Guest.

The backend will later add its own identity-based cache. Until then the BFF is
the cheapest place to absorb this repeated load. The BFF already proxies every
FHIR request, so it can serve these reads without touching the backend.

# Decision

Add a 24-hour in-memory cache in the BFF for GET requests that every role,
including Guest, may read.

> Superseded in part by `@docs/ADR/040-aggregate-count-cache.md`: identity-free
> `_summary=count` queries are now served to authenticated sessions too, with a
> 30-minute TTL. Every other rule below still holds.

**Key**

- The key is the request path plus the sorted query string.
- The key contains no identity, because the cache only stores anonymous
  responses. Identity is gated at the request, not encoded in the key.

**Anonymous only**

- The cache serves anonymous requests only. A request carrying an
  `Authorization` header, an `sAccessToken` cookie or the superadmin API-key
  cookie bypasses both the cache read and the cache store.
- Reason: the backend reduces Practitioner resources to public fields for
  non-owners (Guest, Patient, non-owner Practitioner, Researcher) and returns
  full fields to the owner, Clinic Admin and Superadmin. The same path and
  query can therefore produce identity-dependent bodies, so a cached response
  must never cross identities in either direction.
- Authenticated traffic is not cached at BFF level at all; React Query already
  caches per user for one hour.

**Allowlist**

Only these resource types are cached:

- Questionnaire, ResearchStudy, Organization, HealthcareService, Location,
  Media, CodeSystem, ValueSet.
- PractitionerRole, only when the query has no `practitioner` or `actor`
  parameter.
- `_summary=count` on QuestionnaireResponse and ResearchSubject, only when the
  query has no identity parameters.

**Never cached**

- Any request carrying a session credential (see Anonymous only).
- Slot, Schedule, Appointment and Practitioner.
- Any request carrying identity parameters.

**Storage semantics**

- Only 200 responses are stored.
- Responses carrying `Set-Cookie` are not stored.
- Entries are capped by entry size and total size to bound memory.
- A miss uses single-flight, so concurrent requests for the same key produce
  one backend fetch.

**Invalidation**

- A write through the BFF invalidates the resource type it touched, including
  writes made by an authenticated session: the anonymous entries are dropped
  even though the write itself is never cached.
- A Bundle POST invalidates everything, unless every entry is a GET.
  ADR 035 narrows this: a read-only batch POST keeps the cache.

# Impact

- Repeated public catalog reads no longer hit the FHIR server, cutting load and
  latency for respondents.
- Cached responses skip the backend RBAC check. Two guards keep that safe: the
  allowlist stays limited to data Guest may read, and only anonymous requests
  may read or fill the cache.
- Edits made outside the BFF stay stale in the cache until the process
  restarts or the entry is invalidated by a BFF write.
- Multiple replicas keep independent caches, so invalidation only affects the
  replica that handled the write. Consistency across replicas waits for the
  backend cache.
- Read-only batch POSTs no longer clear the cache. See
  `@docs/ADR/035-read-only-batch-cache.md`.
- Authenticated reads and their Practitioner projections bypass the cache, so
  they always reflect the caller's own identity.
