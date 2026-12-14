import type { StudyProgress } from '@/utils/fhir/research';
import type { QueryClient, UseQueryResult } from '@tanstack/react-query';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import type { ApiClient } from '../api';
import { fetchStudiesByIds } from './research-catalogue';
import { hydrateStudies } from './study-parties';

/**
 * Fetches one study with its batches, whatever its status.
 *
 * @param id - ResearchStudy id.
 * @param queryClient - TanStack query client used for directory hydration.
 * @param client - Optional API client instance.
 * @returns The hydrated study, or null when not found.
 */
export async function fetchStudyById(
  id: string,
  queryClient: QueryClient,
  client?: ApiClient
): Promise<StudyProgress | null> {
  const today = format(new Date(), 'yyyy-MM-dd');
  const found = await fetchStudiesByIds([id], today, client);
  if (!found[0]) return null;
  const [hydrated] = await hydrateStudies(queryClient, [found[0]], client);
  return hydrated ?? null;
}

/**
 * Loads one study with its batches, whatever its status.
 *
 * @param id - ResearchStudy id; the query is disabled when empty.
 * @returns React Query result; data is null when the study is not found.
 */
export function useStudyById(id: string): UseQueryResult<StudyProgress | null> {
  const queryClient = useQueryClient();
  return useQuery<StudyProgress | null>({
    queryKey: ['research-study', id],
    enabled: Boolean(id),
    queryFn: () => fetchStudyById(id, queryClient)
  });
}
