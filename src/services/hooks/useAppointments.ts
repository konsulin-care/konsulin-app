import type { ApiClient } from '@/services/api';
import { apiRequest } from '@/services/api-request';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { Bundle } from 'fhir/r4';

type Role = 'Patient' | 'Practitioner';

/**
 * Fetch one page of appointments for a patient or practitioner.
 *
 * Reads `Bundle.link[rel=next]` for cursor-based pagination and includes
 * related resources via `_include`.
 *
 * @param role - 'Patient' or 'Practitioner'
 * @param fhirId - FHIR resource ID of the actor
 * @param pageToken - Optional pagination cursor from the previous page
 * @param client - Optional API client override
 * @returns Appointment bundle for the requested page
 */
export async function fetchAppointments(
  role: Role,
  fhirId: string,
  pageToken?: string,
  client?: ApiClient
): Promise<Bundle> {
  const includeParams =
    role === 'Patient'
      ? [
          '_include=Appointment:slot',
          '_include=Appointment:actor:PractitionerRole',
          '_include:iterate=PractitionerRole:practitioner'
        ]
      : ['_include=Appointment:slot', '_include=Appointment:actor:Patient'];
  const params = [
    `actor=${role}/${fhirId}`,
    '_count=10',
    '_sort=-_lastUpdated',
    ...includeParams
  ];
  if (pageToken) {
    params.push(`pageToken=${pageToken}`);
  }
  const url = `/fhir/Appointment?${params.join('&')}`;
  return apiRequest<Bundle>('GET', url, { client });
}

/**
 * Fetch paginated appointments for a patient or practitioner.
 *
 * Uses infinite query with `_count=10` and `_sort=-_lastUpdated`.
 * Reads `Bundle.link[rel=next]` for cursor-based pagination.
 * Includes related resources via `_include`.
 *
 * @param role - 'Patient' or 'Practitioner'
 * @param fhirId - FHIR resource ID of the actor
 * @returns Infinite query result with paginated appointment bundles
 */
export function useAppointments(role: Role, fhirId: string) {
  return useInfiniteQuery({
    queryKey: ['appointments', role, fhirId],
    queryFn: ({ pageParam }) =>
      fetchAppointments(
        role,
        fhirId,
        pageParam ? String(pageParam) : undefined
      ),
    initialPageParam: undefined,
    getNextPageParam: lastPage => {
      const nextLink = lastPage.link?.find(l => l.relation === 'next');
      return nextLink?.url
        ? (new URL(nextLink.url, 'http://localhost').searchParams.get(
            'pageToken'
          ) ?? undefined)
        : undefined;
    },
    enabled: Boolean(fhirId)
  });
}
