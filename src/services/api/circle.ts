import { deriveCircleStats, type CircleStats } from '@/utils/circle-stats';
import { useQuery } from '@tanstack/react-query';
import type { Bundle, Communication } from 'fhir/r4';
import type { ApiClient } from '../api';
import { apiRequest } from '../api-request';

/**
 * Fetches the current user's referral Communications and derives circle stats.
 *
 * @param fhirId - The patient's FHIR id.
 * @param client - Optional API client override.
 * @returns Derived joined/converted circle counts.
 */
export async function fetchCircleStats(
  fhirId: string,
  client?: ApiClient
): Promise<CircleStats> {
  const data = await apiRequest<Bundle<Communication>>(
    'GET',
    `/fhir/Communication?sender=Patient/${fhirId}&topic=research-referral&_elements=recipient&_count=500`,
    { client }
  );
  const communications = (data.entry ?? [])
    .map(entry => entry.resource)
    .filter(
      (resource): resource is Communication =>
        resource?.resourceType === 'Communication'
    );
  return deriveCircleStats(communications);
}

/**
 * Fetches the current user's referral Communications (sender = the user,
 * topic = research-referral) and derives circle stats: distinct referees who
 * completed a batch through the user's link.
 *
 * Disabled when no fhirId is provided (guests have no circle to credit).
 *
 * @param fhirId - The patient's FHIR id.
 * @returns React Query result with joined/converted counts.
 */
export function useCircleStats(fhirId?: string) {
  return useQuery({
    queryKey: ['circle-stats', fhirId ?? 'none'],
    enabled: Boolean(fhirId),
    staleTime: 15 * 60_000,
    queryFn: (): Promise<CircleStats> => fetchCircleStats(fhirId ?? '')
  });
}
