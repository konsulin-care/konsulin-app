import { useQuery } from '@tanstack/react-query';
import type { Organization } from 'fhir/r4';
import type { ApiClient } from '../api';
import { apiRequest } from '../api-request';

/**
 * Fetches the display name of an Organization.
 *
 * @param organizationId - Organization id.
 * @param client - Optional API client override.
 * @returns The organization name, or an empty string when missing.
 */
export async function fetchOrganizationName(
  organizationId: string,
  client?: ApiClient
): Promise<string> {
  const data = await apiRequest<Organization>(
    'GET',
    `/fhir/Organization/${organizationId}`,
    { client }
  );
  return data.name ?? '';
}

/**
 * Fetches the display name of an Organization.
 *
 * Issues `GET /fhir/Organization/{id}` and returns `Organization.name`.
 * The query stays disabled while no organization id is given.
 *
 * @param organizationId - Organization id, or undefined to skip the request.
 * @returns React Query result whose data is the organization name.
 */
export function useOrganizationName(organizationId: string | undefined) {
  return useQuery({
    queryKey: ['organization-name', organizationId],
    enabled: Boolean(organizationId),
    queryFn: (): Promise<string> => fetchOrganizationName(organizationId ?? '')
  });
}
