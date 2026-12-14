import type { ApiClient } from '@/services/api';
import { apiRequest } from '@/services/api-request';
import { FhirSystems } from '@/utils/fhir/extensions';
import { mergeNames } from '@/utils/helper';
import type {
  Bundle,
  Organization,
  Practitioner,
  PractitionerRole
} from 'fhir/r4';

/** A searchable organization reduced to its id and name. */
export interface OrganizationSearchResult {
  /** Organization id, used as `Organization/<id>` references. */
  id: string;
  /** Display name of the organization. */
  name: string;
}

/** A searchable researcher role reduced to role id, name and organization. */
export interface ResearcherSearchResult {
  /** PractitionerRole id, used as `PractitionerRole/<id>` references. */
  roleId: string;
  /** Merged Practitioner name. */
  name: string;
  /** Organization id parsed from `organization.reference`, when present. */
  organizationId?: string;
}

/** Minimum trimmed query length before a search is issued. */
const MIN_QUERY_LENGTH = 2;

/** FHIR identifier system carrying the ROR id of an Organization. */
export const ROR_SYSTEM = 'https://ror.org';

/**
 * Extract the bare id from a FHIR reference such as `Organization/org-1`.
 *
 * @param reference - The reference string, possibly undefined.
 * @returns The trailing id, or undefined when absent.
 */
function idFromReference(reference?: string): string | undefined {
  if (!reference) return undefined;
  const parts = reference.split('/').filter(Boolean);
  return parts.at(-1);
}

/**
 * Search organizations by name.
 *
 * Returns an empty list without a request when the trimmed name is shorter
 * than two characters.
 *
 * @param name - Partial organization name to search for.
 * @param client - Optional authenticated FHIR client.
 * @returns One id and name pair per matching Organization.
 */
export async function searchOrganizations(
  name: string,
  client?: ApiClient
): Promise<OrganizationSearchResult[]> {
  const query = name.trim();
  if (query.length < MIN_QUERY_LENGTH) return [];

  const data = await apiRequest<Bundle<Organization>>(
    'GET',
    `/fhir/Organization?name=${encodeURIComponent(query)}&_count=20`,
    { client }
  );
  return (data.entry ?? [])
    .map(entry => entry.resource)
    .filter(
      (resource): resource is Organization & { id: string } =>
        resource?.resourceType === 'Organization' && Boolean(resource.id)
    )
    .map(resource => ({ id: resource.id, name: resource.name ?? '' }));
}

/**
 * Extract the ROR id from an Organization's identifiers.
 *
 * @param organization - The returned Organization.
 * @returns The identifier value for the ROR system, or undefined.
 */
function rorIdOf(organization: Organization): string | undefined {
  return organization.identifier?.find(
    identifier => identifier.system === ROR_SYSTEM
  )?.value;
}

/**
 * Look up stored Organizations by their ROR ids in one request.
 *
 * The identifiers are sent comma-joined, which Blaze treats as an OR match.
 * Returns an empty map without a request when the id list is empty.
 *
 * @param rorIds - ROR suffixes to resolve.
 * @param client - Optional authenticated FHIR client.
 * @returns ROR id to stored Organization id and name.
 */
export async function findOrganizationsByRorIds(
  rorIds: string[],
  client?: ApiClient
): Promise<Map<string, OrganizationSearchResult>> {
  const result = new Map<string, OrganizationSearchResult>();
  if (rorIds.length === 0) return result;

  const identifiers = rorIds
    .map(id => encodeURIComponent(`${ROR_SYSTEM}|${id}`))
    .join(',');
  const data = await apiRequest<Bundle<Organization>>(
    'GET',
    `/fhir/Organization?identifier=${identifiers}&_count=${rorIds.length}`,
    { client }
  );

  for (const entry of data.entry ?? []) {
    const resource = entry.resource;
    if (resource?.resourceType !== 'Organization' || !resource.id) continue;
    const rorId = rorIdOf(resource);
    if (!rorId) continue;
    result.set(rorId, { id: resource.id, name: resource.name ?? '' });
  }

  return result;
}

/**
 * Index the included Practitioners of a searchset by bare id.
 *
 * @param bundle - Bundle returned by the PractitionerRole search.
 * @returns Practitioner id to merged name.
 */
function includedPractitionerNames(bundle: Bundle): Map<string, string> {
  const names = new Map<string, string>();
  for (const entry of bundle.entry ?? []) {
    const resource = entry.resource as Practitioner | undefined;
    if (resource?.resourceType !== 'Practitioner' || !resource.id) continue;
    names.set(resource.id, mergeNames(resource.name ?? []));
  }
  return names;
}

/**
 * Search active researcher PractitionerRoles by practitioner name.
 *
 * Includes the Practitioner of each role so the name resolves in one request.
 * Returns an empty list without a request when the trimmed name is shorter
 * than two characters.
 *
 * @param name - Partial practitioner name to search for.
 * @param client - Optional authenticated FHIR client.
 * @returns One entry per matching role with the included Practitioner's name.
 */
export async function searchResearchers(
  name: string,
  client?: ApiClient
): Promise<ResearcherSearchResult[]> {
  const query = name.trim();
  if (query.length < MIN_QUERY_LENGTH) return [];

  const role = `${FhirSystems.practitionerRole}|researcher`;
  const data = await apiRequest<Bundle<PractitionerRole>>(
    'GET',
    `/fhir/PractitionerRole?role=${role}` +
      `&practitioner.name=${encodeURIComponent(query)}&active=true` +
      '&_include=PractitionerRole:practitioner&_count=20',
    { client }
  );

  const practitionerNames = includedPractitionerNames(data);
  return (data.entry ?? [])
    .map(entry => entry.resource)
    .filter(
      (resource): resource is PractitionerRole & { id: string } =>
        resource?.resourceType === 'PractitionerRole' && Boolean(resource.id)
    )
    .map(resource => {
      const practitionerId = idFromReference(resource.practitioner?.reference);
      const name = practitionerId
        ? (practitionerNames.get(practitionerId) ?? '')
        : '';
      const organizationId = idFromReference(resource.organization?.reference);
      return organizationId
        ? { roleId: resource.id, name, organizationId }
        : { roleId: resource.id, name };
    });
}
