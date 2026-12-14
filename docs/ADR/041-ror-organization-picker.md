---
title: ROR Organization Picker
description: Browser-side ROR v2 typeahead merged with FHIR Organization search for sponsor and collaborator pickers
status: accepted
date: 2026-12-12
---

# Context

Researcher forms at `/research/register` and `/research/edit` need sponsor and
collaborating organizations. Today both fields are plain inputs resolved by
free text, so the same institution is stored under several names and the
ResearchStudy points at organizations nobody validated. ROR (Research
Organization Registry, `https://ror.org`) is the authoritative registry of
research organizations and publishes a v2 API.

Options considered:

- Search only FHIR `Organization?name=<q>`, so the picker sees only what is
  already stored.
- Search only ROR and create every picked organization on submit.
- Search both and merge, so existing records stay reusable while new
  institutions can be registered.

Constraints:

- ROR v2 `GET /organizations?query=<q>` supports `filter=status:active`.
- ROR rate-limits per IP at 2000 requests per 5 minutes. Routing the calls
  through the BFF would collapse every researcher behind one IP. A future
  `Client-Id` header can raise the limit, but is not required now.
- Blaze 1.7.0 conditional create inside a transaction breaks references to a
  matched `urn:uuid` (see `@docs/agents/research-organizations.md`), and the
  backend only lets Superadmin write `Organization` through the FHIR proxy.
  Organizations are therefore stored by the backend, see
  `@docs/ADR/042-study-organization-creation.md`.

# Decision

Use one shared picker for sponsor and collaborating organizations. It searches
ROR and FHIR in parallel from the browser, merges the results, and defers all
writes to the submit transaction.

- Search: one box, minimum 3 characters, 300 ms debounce. In parallel
  `GET https://api.ror.org/v2/organizations?query=<q>&filter=status:active`
  from the browser (no BFF hop) and FHIR `Organization?name=<q>`. Then a single
  FHIR `Organization?identifier=https://ror.org|a,https://ror.org|b` lookup for
  the returned ROR ids. Merge into one list and dedupe by stored id. Each row
  shows the display name and a secondary line "City, Country". No ROR badge.
- Picking a ROR-only organization needs no dialog. The last row, `Add "<query>"
as a new organization`, opens a small dialog with the name prefilled and
  optional country and website.
- Pending organizations stay in form state as `PendingOrganization[]`; their
  ids in `sponsorOrganizationId` / `collaboratorOrganizationIds` are keys
  `ror:<rorId>` or `new:<uuid>`. They are written only on submit.
- Submit sends the referenced pending organizations to
  `POST /api/v1/research/organizations`, which stores or resolves them and
  returns their ids. The ids are written back into the form, then the study is
  written in one FHIR transaction Bundle that references real
  `Organization/<id>` resources only. There is no conflict retry.
- ROR ids are stored as `Organization.identifier = { system: 'https://ror.org',
value: '<9-char suffix>' }`.

Calling ROR from the browser spreads the request budget across users instead of
sharing a single server IP. Writing the ids back into the form means a retry
after a failed study write never creates the same organization twice.

# Impact

- Search depends on ROR availability; a ROR failure degrades to FHIR-only
  results instead of blocking the form.
- Browser calls to a third-party origin mean CORS and the per-user IP limit
  matter, but the BFF stays free of a new proxy family. A `Client-Id` header
  can be added later without a schema change.
- The submit path makes one extra request before the study transaction. The
  study transaction itself carries no Organization entries, so the collaborator
  tags always derive from real references.
- Organizations become real FHIR resources only on submit, so abandoned forms
  leave no residue. A study write that fails after the organization request
  leaves the stored organizations in place; ROR ones are idempotent and the
  form keeps their ids.
- The identifier system is stable, so later syncs can look organizations up by
  `https://ror.org|<suffix>`.
