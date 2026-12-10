import {
  isPendingOrganizationId,
  type PendingOrganization
} from '@/app/research/pending-organization';
import type { StudyPartiesFormValues } from '@/app/research/study-parties-schema';
import {
  findOrganizationsByRorIds,
  type OrganizationSearchResult
} from '@/services/api/party-search';
import type { AxiosInstance } from 'axios';
import type { BundleEntry, Organization } from 'fhir/r4';

/** FHIR identifier system carrying the ROR id of an Organization. */
const ROR_SYSTEM = 'https://ror.org';

/** Prefix of a temporary reference to an entry created in the same bundle. */
const URN_UUID_PREFIX = 'urn:uuid:';

/** Outcome of resolving the pending organizations of a study form. */
export interface ResolvedPendingOrganizations {
  /** POST Organization entries for pending organizations missing in FHIR. */
  entries: BundleEntry[];
  /** Form values with pending keys replaced and `newOrganizations` cleared. */
  values: StudyPartiesFormValues;
}

/**
 * Build the optional address block of a pending organization.
 *
 * @param pending - The pending organization.
 * @returns One address with the known city and country parts, or undefined.
 */
function addressOf(
  pending: PendingOrganization
): Organization['address'] | undefined {
  const address: NonNullable<Organization['address']>[number] = {
    ...(pending.city ? { city: pending.city } : {}),
    ...(pending.country ? { country: pending.country } : {})
  };
  return Object.keys(address).length > 0 ? [address] : undefined;
}

/**
 * Build the optional URL telecom block of a pending organization.
 *
 * @param pending - The pending organization.
 * @returns One `url` telecom entry, or undefined without a website.
 */
function telecomOf(
  pending: PendingOrganization
): Organization['telecom'] | undefined {
  return pending.website
    ? [{ system: 'url', value: pending.website }]
    : undefined;
}

/**
 * Build the Organization resource for a pending organization.
 *
 * ROR-derived organizations carry the ROR identifier; user-added ones do not.
 *
 * @param pending - The pending organization.
 * @returns The Organization to create.
 */
function organizationOf(pending: PendingOrganization): Organization {
  const address = addressOf(pending);
  const telecom = telecomOf(pending);
  return {
    resourceType: 'Organization',
    active: true,
    name: pending.name,
    ...(pending.aliases && pending.aliases.length > 0
      ? { alias: pending.aliases }
      : {}),
    ...(pending.rorId
      ? { identifier: [{ system: ROR_SYSTEM, value: pending.rorId }] }
      : {}),
    ...(address ? { address } : {}),
    ...(telecom ? { telecom } : {})
  };
}

/**
 * Build the transaction entry that creates a pending organization.
 *
 * A ROR-derived organization keeps `ifNoneExist` as a race guard; a
 * user-added one has no conditional create.
 *
 * @param pending - The pending organization.
 * @param tempId - The urn:uuid id shared by the entry and its references.
 * @returns The POST Organization bundle entry.
 */
function entryOf(pending: PendingOrganization, tempId: string): BundleEntry {
  return {
    fullUrl: `${URN_UUID_PREFIX}${tempId}`,
    resource: organizationOf(pending),
    request: {
      method: 'POST',
      url: 'Organization',
      ...(pending.rorId
        ? { ifNoneExist: `identifier=${ROR_SYSTEM}|${pending.rorId}` }
        : {})
    }
  };
}

/**
 * Collect the pending keys referenced by the sponsor and the collaborators.
 *
 * @param values - The study parties form values.
 * @returns The referenced pending organization keys.
 */
function referencedKeys(values: StudyPartiesFormValues): Set<string> {
  const keys = new Set<string>();
  const sponsor = values.sponsorOrganizationId;
  if (sponsor && isPendingOrganizationId(sponsor)) keys.add(sponsor);
  for (const id of values.collaboratorOrganizationIds ?? []) {
    if (isPendingOrganizationId(id)) keys.add(id);
  }
  return keys;
}

/**
 * Map the pending organizations of a form to transaction entries.
 *
 * Only pending organizations referenced by the sponsor or a collaborator are
 * considered; unreferenced ones are dropped. ROR-derived organizations already
 * stored in FHIR are resolved to their stored id with one lookup.
 *
 * @param API - The authenticated FHIR client.
 * @param values - The study parties form values.
 * @returns The Organization entries to create and the updated form values.
 */
export async function resolvePendingOrganizations(
  API: AxiosInstance,
  values: StudyPartiesFormValues
): Promise<ResolvedPendingOrganizations> {
  const referenced = referencedKeys(values);
  const pending = (values.newOrganizations ?? []).filter(organization =>
    referenced.has(organization.key)
  );
  const rorIds = pending
    .map(organization => organization.rorId)
    .filter(Boolean);
  const stored = await findOrganizationsByRorIds(API, rorIds);

  const entries: BundleEntry[] = [];
  const replacements = new Map<string, string>();

  for (const organization of pending) {
    const match: OrganizationSearchResult | undefined =
      organization.rorId === undefined
        ? undefined
        : stored.get(organization.rorId);
    if (match) {
      replacements.set(organization.key, match.id);
      continue;
    }
    const tempId = crypto.randomUUID();
    entries.push(entryOf(organization, tempId));
    replacements.set(organization.key, `${URN_UUID_PREFIX}${tempId}`);
  }

  const replaceId = (id: string): string => replacements.get(id) ?? id;
  const sponsor = values.sponsorOrganizationId;
  return {
    entries,
    values: {
      ...values,
      sponsorOrganizationId: sponsor ? replaceId(sponsor) : sponsor,
      collaboratorOrganizationIds: (
        values.collaboratorOrganizationIds ?? []
      ).map(id => replaceId(id)),
      newOrganizations: []
    }
  };
}
