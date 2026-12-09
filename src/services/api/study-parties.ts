import { getStudyCollaborators } from '@/utils/fhir/study-collaborators';
import {
  collaboratorNames,
  hydrateStudyParties,
  studyPartyReferences,
  type StudyCollaboratorName
} from '@/utils/fhir/study-party-names';
import type { QueryClient, UseQueryResult } from '@tanstack/react-query';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { AxiosInstance } from 'axios';
import type { ResearchStudy } from 'fhir/r4';
import { getAPI } from '../api';
import { fetchDirectory } from './directory';

/**
 * Hydrate the party displays of a list of studies from the directory.
 *
 * The directory lookup is best-effort: a rejected lookup leaves the items
 * unchanged, because names are display-only. Studies without party references
 * skip the request entirely.
 *
 * @param queryClient - TanStack query client holding the directory cache.
 * @param API - Authenticated FHIR client.
 * @param items - Items carrying one ResearchStudy each.
 * @returns The items with hydrated studies, or the input unchanged on failure.
 */
export async function hydrateStudies<T extends { study: ResearchStudy }>(
  queryClient: QueryClient,
  API: AxiosInstance,
  items: T[]
): Promise<T[]> {
  const references = studyPartyReferences(items.map(item => item.study));
  if (references.length === 0) {
    return items;
  }
  try {
    const directory = await fetchDirectory(queryClient, API, references);
    return items.map(item => ({
      ...item,
      study: hydrateStudyParties(item.study, directory)
    }));
  } catch {
    return items;
  }
}

/**
 * Resolve the collaborator names of one study through the directory.
 *
 * The query key includes the study id and its collaborator references, so a
 * changed party list refetches. The query is disabled without a study.
 *
 * @param study - ResearchStudy to resolve, or undefined to disable the query.
 * @returns React Query result with one name entry per collaborator.
 */
export function useStudyCollaboratorNames(
  study: ResearchStudy | undefined
): UseQueryResult<StudyCollaboratorName[]> {
  const queryClient = useQueryClient();
  const studyId = study?.id ?? '';
  const references = study
    ? [
        ...new Set(
          getStudyCollaborators(study).map(
            collaborator => collaborator.reference
          )
        )
      ]
    : [];

  return useQuery<StudyCollaboratorName[]>({
    queryKey: ['study-collaborator-names', studyId, references],
    enabled: Boolean(study),
    queryFn: async () => {
      if (!study) return [];
      const API = await getAPI();
      const directory = await fetchDirectory(queryClient, API, references);
      return collaboratorNames(study, directory);
    }
  });
}
