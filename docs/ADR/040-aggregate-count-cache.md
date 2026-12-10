---
title: Aggregate Count Cache
description: Identity-free `_summary=count` FHIR queries are cached for authenticated sessions with a 30-minute TTL
status: accepted
date: 2026-12-10
---

# Context

The researcher home page fires one count query per batch, per study and per
week to render participation totals. ADR 030 made the BFF shared cache
anonymous-only: the backend projects catalog data per identity, so a response
produced for a session must never be stored in or served from a shared entry.
That ruled out every count query for a logged-in researcher, which is exactly
the audience that loads them. A researcher page therefore reached the FHIR
server with ~24 requests in a burst and tripped the backend rate limiter.

Options considered:

- Keep the anonymous-only rule and add a BFF aggregate endpoint that returns
  every count in one response.
- Narrow the rule per cache class, so only provably identity-free responses are
  shared.
- Cache nothing and rely on client-side throttling alone.

# Decision

Narrow the rule per cache class instead of adding an aggregate endpoint.

`proxycache.Classify` returns `ClassAggregateCount` for a
`QuestionnaireResponse` or `ResearchSubject` GET that asks for `_summary=count`
and carries no identity param (`author`, `identifier`, `subject`, `patient`,
`individual`, `practitioner`, `actor`, `performer`, `participant`, `_has:*`).
Such a response is a Bundle with a `total` and no resources, so it leaks no
identity and is served from the shared cache for every session, authenticated or
anonymous. Every other cacheable read stays `ClassPublicCatalog` and stays
anonymous-only per ADR 030.

Aggregate count entries carry their own TTL of 30 minutes, matching the browser
`staleTime` for the same queries, while catalog entries keep the 24 hour TTL. A
write to the cached resource type still invalidates the affected entries
immediately, so the TTL is a bound on staleness, not the correctness mechanism.

# Impact

- A researcher's first page load warms the counts; later loads and other
  researchers hit the shared entry, so upstream count traffic stops scaling with
  the number of researchers.
- Count freshness is bounded by 30 minutes, but any submission that changes a
  count invalidates it at once.
- The cache is in-memory per BFF instance: with N replicas the hit rate divides
  by N. A Redis-backed cache would fix that if the traffic ever justifies it.
- The 5 requests/second client limiter with a 429 cooldown (ADR 019) remains the
  backstop for anything the cache misses.
