'use client';

import { ResearcherRoleCode } from '@/constants/practitioner-roles';
import { useQuery } from '@tanstack/react-query';
import type { AxiosInstance } from 'axios';
import type { Bundle, PractitionerRole } from 'fhir/r4';
import { getAPI } from '../api';

/** An active researcher PractitionerRole, reduced for study party selection. */
export interface ResearcherRole {
  /** PractitionerRole id, used as `PractitionerRole/<id>` references. */
  id: string;
  /** Organization id parsed from `organization.reference`, when present. */
  organizationId?: string;
}

/** Query key for the caller's researcher roles. */
export function researcherRolesQueryKey(practitionerId?: string) {
  return ['researcher-roles', practitionerId] as const;
}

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
 * Reduce a PractitionerRole bundle to the researcher roles it contains.
 *
 * @param bundle - Bundle returned by the PractitionerRole search.
 * @returns One entry per PractitionerRole that carries an id.
 */
export function parseResearcherRoles(
  bundle: Bundle<PractitionerRole>
): ResearcherRole[] {
  return (bundle.entry ?? [])
    .map(entry => entry.resource)
    .filter(
      (resource): resource is PractitionerRole & { id: string } =>
        resource?.resourceType === 'PractitionerRole' && Boolean(resource.id)
    )
    .map(resource => {
      const organizationId = idFromReference(resource.organization?.reference);
      return organizationId
        ? { id: resource.id, organizationId }
        : { id: resource.id };
    });
}

/**
 * Fetch the active researcher roles of a practitioner.
 *
 * @param API - The authenticated FHIR client.
 * @param practitionerId - Bare Practitioner id (no resource type prefix).
 * @returns The researcher roles found for that practitioner.
 */
export async function fetchResearcherRoles(
  API: AxiosInstance,
  practitionerId: string
): Promise<ResearcherRole[]> {
  const role = `${ResearcherRoleCode.system}|${ResearcherRoleCode.code}`;
  const response = await API.get<Bundle<PractitionerRole>>(
    `/fhir/PractitionerRole?practitioner=Practitioner/${practitionerId}` +
      `&role=${role}&active=true`
  );
  return parseResearcherRoles(response.data);
}

/**
 * React Query hook for the caller's active researcher roles.
 *
 * @param practitionerId - Bare Practitioner id; the query stays idle without it.
 * @returns Query result with the researcher roles.
 */
export function useResearcherRoles(practitionerId?: string) {
  return useQuery({
    queryKey: researcherRolesQueryKey(practitionerId),
    enabled: Boolean(practitionerId),
    staleTime: 60 * 60_000,
    queryFn: async (): Promise<ResearcherRole[]> => {
      if (!practitionerId) return [];
      const API = await getAPI();
      return fetchResearcherRoles(API, practitionerId);
    }
  });
}
