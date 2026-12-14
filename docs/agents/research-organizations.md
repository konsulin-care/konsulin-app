# Research Organizations

How the organization picker resolves sponsor and collaborating organizations,
and how pending picks become FHIR `Organization` resources on submit.

## Picker flow

One shared component serves `sponsorOrganizationId` (single) and
`collaboratorOrganizationIds` (multi). It is an async combobox built on
`@/components/shared/async-combobox` (popover + cmdk, `shouldFilter={false}`),
not the client-filtering `shared/combobox.tsx`.

- Picked entries render as pills inside the field; the x removes them.
- Clicking the field opens the search with the current pick(s) pinned at the
  top (checkmark), followed by at most 10 results.
- Single mode closes after a pick and replaces the previous one. Multi mode
  keeps the list open and appends.
- Minimum 3 characters, 300 ms debounce.
- Parallel calls: ROR v2 `GET
https://api.ror.org/v2/organizations?query=<q>&filter=status:active` from the
  browser (no BFF), and FHIR `Organization?name=<q>`.
- Follow-up FHIR lookup for returned ROR ids:
  `Organization?identifier=https://ror.org|a,https://ror.org|b`.
- Merge both lists, dedupe by stored id. Row = display name + secondary line
  "City, Country". No ROR badge.
- The last row `+ Add "<query>" as a new organization` with the lucide `Plus`
  icon opens a small dialog: name prefilled, optional country and website.
- Mobile (max-width: 767px) uses a vaul Drawer sheet.
- ROR calls are browser-side on purpose: the per-IP limit is 2000 requests per
  5 minutes, so each user spends their own budget. A future `Client-Id` header
  can raise it.

## Pending keys

Picks that have no stored resource yet live in form state:

- `newOrganizations: PendingOrganization[]` holds the dialog-captured data.
- Keys inside `sponsorOrganizationId` / `collaboratorOrganizationIds`:
  - `ror:<rorId>` — a registry organization not yet stored.
  - `new:<uuid>` — a user-created organization not yet stored.
  - a plain FHIR id — already stored, used as-is.

## Submit resolution

Pending organizations are stored ONLY on submit, by the backend.

1. Send the pending organizations the form references (sponsor and
   collaborators) in one `POST /api/v1/research/organizations` call, through
   `createStudyOrganizations`. Unreferenced ones are dropped. No call when none
   is pending.
2. The answer is `{ resolved: { <key>: <organizationId> } }`. A ROR entry
   resolves to the stored Organization or is created as `ror-<suffix>`; a
   user-added entry is always created.
3. `postStudyTransaction` reports the resolved values through `onResolved`
   before the write. The register and edit forms `setValue` the stored ids and
   clear `newOrganizations`, so a retry after a failed write sends
   `Organization/<id>` and makes no second call.
4. Write the `ResearchStudy` and plans in one transaction. It has no
   `Organization` entries, no `urn:uuid` party references and no retry.

See `@docs/ADR/042-study-organization-creation.md`.

ROR id in FHIR: `Organization.identifier = { system: 'https://ror.org',
value: '<9-char suffix>' }`.

## Blaze 1.7.0 pitfall

Study bundles no longer contain `Organization` entries, so this no longer
applies to them. It still applies to any bundle that mixes a conditional create
with `urn:uuid` references. Verified against localhost:8080:

- Conditional create (`request.ifNoneExist`) works inside transactions.
- When it MATCHES an existing resource, other entries referencing its
  `urn:uuid` receive a fresh id and the transaction fails with an
  `OperationOutcome` code `conflict`, "Referential integrity violated".
- Conditional references (`Organization?identifier=...`) are NOT resolved.

Consequence: do not combine a conditional create with `urn:uuid` references to
it in one transaction. Resolve stored ids first.

## Related

- Party model, tags and name resolution: `@docs/agents/research-study-parties.md`
- Decision record: `@docs/ADR/041-ror-organization-picker.md`
