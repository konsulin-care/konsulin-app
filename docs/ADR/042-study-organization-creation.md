---
title: Study Organization Creation
description: The backend stores study-party organizations; the study write only references stored ids
status: accepted
date: 2026-12-14
---

# Context

ADR 041 wrote pending organizations in the same FHIR transaction as the study,
as `POST Organization` entries referenced through `urn:uuid`. Two problems
showed up when a researcher saved a study with an organization that was not
stored yet:

- The backend authorizes every bundle entry. Only Superadmin may
  `POST /fhir/Organization`, so the save failed with 401.
- The backend requires every collaborator party reference to be
  `Organization/<id>` or `PractitionerRole/<id>` and the `meta.tag` index to
  match it. A `urn:uuid` reference cannot be tagged by the client, so the study
  would be rejected, and a stored study would stay inconsistent.

# Decision

The backend owns organization creation. The client resolves pending
organizations through one endpoint, writes the stored ids back into the form,
then writes the study.

- Endpoint: `POST /api/v1/research/organizations`, Researcher role, rate
  limited per caller.
- Request: `{ organizations: [{ key, rorId?, name, aliases?, city?, country?,
website? }] }`, at most 20 entries. `key` is the form key (`ror:<rorId>` or
  `new:<uuid>`) and is echoed back.
- Answer: raw JSON `{ resolved: { <key>: <organizationId> } }`, no envelope.
- A ROR entry resolves to the stored Organization with that ROR identifier, or
  is created under the id `ror-<rorId>`. An entry without a ROR id is always
  created.
- Client: `createStudyOrganizations` in `@/services/api/study-organizations`,
  called by `resolvePendingOrganizations` with the pending organizations the
  form references.
- `postStudyTransaction` resolves, reports the resolved values through
  `onResolved`, then posts one bundle with the study entries only. The register
  and edit forms use the callback to `setValue` the stored ids and clear
  `newOrganizations`, so a retry sends `Organization/<id>` directly.
- The conflict retry is removed. Nothing in the bundle can conflict on a
  matched conditional create any more.

# Impact

- The save no longer needs write access to `Organization`, and the collaborator
  tags derive from real references, so later edits stay consistent.
- One more request per save that has pending organizations. None otherwise.
- A study write that fails after the request leaves the organizations stored.
  ROR ones are idempotent. A user-added one is kept by id in the form, so a
  retry does not create a duplicate. Closing the form first can still leave an
  unreferenced organization; it stays findable through the name search.
- A user-added organization has no identifier, so the backend cannot dedupe it.
  The picker lists same-name results first and the add dialog warns about them.
- Search, pending keys and the ROR picker stay as described in
  `@docs/ADR/041-ror-organization-picker.md`.
