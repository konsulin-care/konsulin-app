# Research Researcher Invite

How the study form finds a collaborating researcher by exact email and invites
one. Calls go through `getAPI()` from `@/services/api` (axios, baseURL
`/proxy`). The backend is being built against this contract.

## Lookup

- Collaborating researchers are searched by exact email, not by name.
- `GET /api/v1/research/researchers?email=<email>`.
- Email is trimmed and lowercased before the call. An implausible address
  returns `not_found` without a request.
- Statuses:
  - `researcher` — a researcher exists.
  - `not_researcher` — a practitioner exists but has no researcher role.
  - `not_found` — no account for that email.

Response body:

```json
{
  "status": "researcher",
  "practitionerId": "Practitioner/1",
  "name": "Dr. Sari",
  "affiliations": [
    {
      "practitionerRoleId": "PractitionerRole/1",
      "organizationId": "Organization/1",
      "organizationName": "University"
    }
  ]
}
```

`practitionerId`, `name` and `affiliations` are optional on the wire;
`affiliations` defaults to `[]`.

## Invite

`not_found` and `not_researcher` offer `+ Invite <email> as researcher`. It
opens a dialog with:

- the email, read-only;
- an optional name;
- optional affiliations, picked with the organization combobox in multi mode.

`POST /api/v1/research/researchers` body:

```json
{
  "email": "new@example.com",
  "name": "Dr. New",
  "organizations": [
    { "id": "Organization/1" },
    { "rorId": "https://ror.org/abc", "name": "ROR Org", "country": "ID" },
    { "name": "New Org", "country": "ID", "website": "https://new.org" }
  ]
}
```

- `name` and `organizations` are optional.
- An organization is one of: an existing `{ id }`, a ROR
  `{ rorId, name, city?, country?, website? }`, or a free-form
  `{ name, country?, website? }`.
- Empty or omitted `organizations` makes the backend use the default Konsulin
  org (`Organization/archetype`, "PT Teman Konsulin Sejawat").

Response body:

```json
{
  "practitionerId": "Practitioner/1",
  "name": "Dr. New",
  "created": true,
  "invited": true,
  "affiliations": []
}
```

After an invite the first returned affiliation is picked as the study's
collaborating party. When there is no affiliation, nothing is picked.

## Study contact

The study contact is the signed-in PI's account email, never an input. See
`@docs/agents/research-study-parties.md`.

## Related

- Organization picker: `@docs/agents/research-organizations.md`
- Party model and tags: `@docs/agents/research-study-parties.md`
