# Research Study Parties

How `ResearchStudy` models its parties, tags, name resolution, dashboard
queries, and the business rules around them. FHIR R4, Blaze behind the
backend proxy.

## Data model

- `principalInvestigator` = `PractitionerRole/<id>` (researcher role). Legacy
  studies may still hold `Practitioner/<id>`; reads accept both. Local Blaze is
  migrated.
- `contact[]` = `ContactDetail` with `telecom: [{ system: 'email', value }]`.
  Deliberate snapshot, edited only by the PI. Empty email means no contact.
- `sponsor` = `Organization/<id>`. Organizations are picked ROR-first, see
  `@docs/agents/research-organizations.md`. A ROR org carries
  `identifier` = `https://ror.org|<suffix>`.
- Collaborators = repeated extension
  `FhirExtensionUrls.researchAssociatedParty`, one per party. Sub-extensions:
  `role` = `{ coding: [{ system: FhirSystems.researchStudyPartyRole,
code: 'collaborator' }] }` and `party` = `{ reference: 'Organization/<id>' |
'PractitionerRole/<id>' }`. The extension is the source of truth.

## Tags and duplication rules

Search index tags live on `ResearchStudy.meta.tag`, derived from the extension,
never authored. Code = bare id.

- `FhirSystems.researchCollaboratorOrganization` — collaborator orgs.
- `FhirSystems.researchCollaboratorPractitionerRole` — collaborator roles.
- `FhirSystems.researchRecruitedByOrganization|<Organization id>` — recruitment
  tag on `ResearchSubject` and research `QuestionnaireResponse`.

Rules:

1. Only collaborators get tags. PI and sponsor use the standard
   `principalinvestigator` / `sponsor` params.
2. Tags hold only the id.
3. One writer, `setStudyCollaborators`, writes the extension and regenerates
   the tags.
4. The UI reads the extension only.

Example searches: `_tag=<org-system>|<orgId>,<role-system>|<roleId>`.

## Name resolution

Never write `Reference.display`. Resolve names on read.

- Per-resource TanStack cache key `['directory', resourceType, id]`,
  `staleTime: 60 * 60_000` (1 hour). Not in the localStorage allowlist.
- Batch lookups in chunks of 50:
  `PractitionerRole?_id=a,b&_include=PractitionerRole:practitioner&_include=PractitionerRole:organization`
  and `Organization?_id=c,d`. Never one request per party.
- Hydrate `principalInvestigator.display` and `sponsor.display` in memory only,
  so readStudyProfile consumers keep working.
- Best-effort: a failed lookup leaves studies unchanged.
- The backend makes the Practitioner `name` public and keeps `telecom`,
  `address`, `birthDate`, `identifier` private. The frontend relies only on
  `name`.

## Dashboard queries

Three searches merged and de-duplicated by study id:

- `principalinvestigator=PractitionerRole/<roleIds>,Practitioner/<fhirId>`
- `sponsor=Organization/<orgIds>`
- `_tag=<collab-org system>|<orgId>,<collab-role system>|<roleId>`

Do not use `_filter`: Blaze silently ignores it.

## Business rules

- Only the PI edits a study and its collaborators. PI transfer is not allowed.
- A user with several roles gets the union of what those roles allow.
- Collaborating-org link `/study?id=<studyId>&org=<OrganizationId>` uses the raw
  org id. Accepted only when the org is the sponsor or a collaborator.
- Access: PI, sponsor org and collaborating researchers get all data;
  collaborating orgs get only participants recruited through their link. Export
  is deferred to the backend databank.
- Recruitment attribution: the `ResearchSubject` tag is authoritative; the
  `QuestionnaireResponse` tag is a convenience copy read from localStorage.
- Guests and patients see PI, sponsor and collaborator names on `/study`.

## Blaze pitfalls

- `_filter` is silently ignored. Use standard params.
- A PUT without `meta` drops all tags. Always spread the stored study.
- `$meta-add` is unsupported.
- A transaction whose `ifNoneExist` conditional create MATCHES makes other
  entries referencing that `urn:uuid` fail with code `conflict`. Conditional
  references are not resolved. See `@docs/agents/research-organizations.md`.

## Environment migration

A Practitioner PI maps to its only active researcher `PractitionerRole`. Stop
for a manual decision when there are 0 or more than 1.
