import { fetchFhirResource } from '@/services/api/fhir-read';
import { useQuery } from '@tanstack/react-query';

/**
 * Fetch a single FHIR resource by resource type and ID.
 *
 * Returns the raw FHIR resource data. Consumer components handle
 * type-specific rendering based on the resource's content.
 */
export function useRecordDetail(
  resourceType: string,
  resourceId: string | null
) {
  return useQuery<Record<string, unknown>>({
    queryKey: ['record-detail', resourceType, resourceId],
    queryFn: () =>
      fetchFhirResource<Record<string, unknown>>(
        `/fhir/${resourceType}/${resourceId}`
      ),
    enabled: Boolean(resourceType) && Boolean(resourceId)
  });
}
