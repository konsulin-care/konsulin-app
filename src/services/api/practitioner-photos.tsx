'use client';

import type { QueryClient } from '@tanstack/react-query';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Practitioner } from 'fhir/r4';
import type { ApiClient } from '../api';
import { directoryKey, fetchDirectory } from './directory';

/** Photo url per author reference, or undefined when the Practitioner has none. */
export type PractitionerPhotos = Record<string, string | undefined>;

/** Photo urls stay fresh for five minutes; the directory itself caches longer. */
export const PHOTO_STALE_TIME = 5 * 60_000;

/**
 * Extract the bare id of a `Practitioner/id` reference.
 *
 * @param reference - FHIR reference string.
 * @returns The practitioner id, or undefined for any other reference type.
 */
function practitionerId(reference: string): string | undefined {
  const [type, id] = reference.split('/').filter(Boolean);
  return type === 'Practitioner' && id ? id : undefined;
}

/**
 * Read one Practitioner from the directory cache written by fetchDirectory.
 *
 * @param queryClient - TanStack query client holding the directory cache.
 * @param reference - `Practitioner/id` reference to look up.
 * @returns The cached Practitioner, or undefined when not cached.
 */
function readPractitioner(
  queryClient: QueryClient,
  reference: string
): Practitioner | undefined {
  const id = practitionerId(reference);
  if (!id) return undefined;
  return queryClient.getQueryData<Practitioner>(
    directoryKey('Practitioner', id)
  );
}

/**
 * Resolve Practitioner photo urls for author references.
 *
 * Cached Practitioners are read straight from the
 * `['directory', 'Practitioner', id]` cache seeded by fetchDirectory; only
 * the references missing from that cache are fetched, and the resolved
 * Practitioners are seeded back into it. References that are not
 * Practitioners, and Practitioners without a photo, map to `undefined`.
 *
 * @param queryClient - TanStack query client holding the directory cache.
 * @param references - Author references such as `Practitioner/p1`.
 * @param client - Optional API client to use instead of the default.
 * @returns Photo url per resolved reference.
 */
export async function resolvePractitionerPhotos(
  queryClient: QueryClient,
  references: string[],
  client?: ApiClient
): Promise<PractitionerPhotos> {
  const uniqueReferences = [...new Set(references)].toSorted((a, b) =>
    a.localeCompare(b)
  );
  const missing = uniqueReferences.filter(
    reference => !readPractitioner(queryClient, reference)
  );

  if (missing.length > 0) {
    await fetchDirectory(queryClient, missing, client);
  }

  const photos: PractitionerPhotos = {};
  for (const reference of uniqueReferences) {
    photos[reference] = readPractitioner(queryClient, reference)?.photo?.[0]
      ?.url;
  }
  return photos;
}

/**
 * React Query options for the author photo lookup of a reference list.
 *
 * @param queryClient - TanStack query client holding the directory cache.
 * @param references - Author references such as `Practitioner/p1`.
 * @param client - Optional API client to use instead of the default.
 * @returns Query key, query function and stale time for the lookup.
 */
export function practitionerPhotosQuery(
  queryClient: QueryClient,
  references: string[],
  client?: ApiClient
): {
  queryKey: readonly unknown[];
  queryFn: () => Promise<PractitionerPhotos>;
  staleTime: number;
} {
  return {
    queryKey: [
      'practitioner-photos',
      [...new Set(references)].toSorted((a, b) => a.localeCompare(b))
    ],
    queryFn: () => resolvePractitionerPhotos(queryClient, references, client),
    staleTime: PHOTO_STALE_TIME
  };
}

/**
 * Hook resolving Practitioner photo urls for author references.
 *
 * Author photos only render on the manage side; participants never see them.
 * The query is disabled without references, and references already present in
 * the directory cache resolve without a request.
 *
 * @param references - Author references such as `Practitioner/p1`.
 * @returns React Query result whose data maps every reference to its photo url.
 */
export function usePractitionerPhotos(references: string[]) {
  const queryClient = useQueryClient();
  return useQuery<PractitionerPhotos>({
    ...practitionerPhotosQuery(queryClient, references),
    enabled: references.length > 0
  });
}
