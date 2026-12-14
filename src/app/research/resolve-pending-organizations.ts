import {
  isPendingOrganizationId,
  type PendingOrganization
} from '@/app/research/pending-organization';
import type { StudyPartiesFormValues } from '@/app/research/study-parties-schema';
import type { ApiClient } from '@/services/api';
import {
  createStudyOrganizations,
  type StudyOrganizationRequest
} from '@/services/api/study-organizations';

/** Outcome of resolving the pending organizations of a study form. */
export interface ResolvedPendingOrganizations {
  /** Form values with pending keys replaced and `newOrganizations` cleared. */
  values: StudyPartiesFormValues;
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
 * Map a pending organization to the endpoint request entry.
 *
 * @param pending - The pending organization.
 * @returns The keyed request entry with only the known fields.
 */
function requestOf(pending: PendingOrganization): StudyOrganizationRequest {
  return {
    key: pending.key,
    name: pending.name,
    ...(pending.rorId ? { rorId: pending.rorId } : {}),
    ...(pending.aliases && pending.aliases.length > 0
      ? { aliases: pending.aliases }
      : {}),
    ...(pending.city ? { city: pending.city } : {}),
    ...(pending.country ? { country: pending.country } : {}),
    ...(pending.website ? { website: pending.website } : {})
  };
}

/**
 * Resolve the pending organizations of a form through the backend.
 *
 * Only pending organizations referenced by the sponsor or a collaborator are
 * sent, in one request; unreferenced ones are dropped. The referenced keys are
 * replaced by the stored Organization ids the endpoint returns, so the study
 * only ever references real `Organization/<id>` resources. A rejected request
 * leaves the input untouched.
 *
 * @param values - The study parties form values.
 * @param client - Optional API client to use for the request.
 * @returns The form values with stored ids and no pending organizations.
 */
export async function resolvePendingOrganizations(
  values: StudyPartiesFormValues,
  client?: ApiClient
): Promise<ResolvedPendingOrganizations> {
  const referenced = referencedKeys(values);
  const requests = (values.newOrganizations ?? [])
    .filter(organization => referenced.has(organization.key))
    .map(organization => requestOf(organization));
  const stored =
    requests.length > 0
      ? await createStudyOrganizations(requests, client)
      : new Map<string, string>();

  const replaceId = (id: string): string => stored.get(id) ?? id;
  const sponsor = values.sponsorOrganizationId;
  return {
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
