'use client';

import { useDebounce } from '@/hooks/useDebounce';
import { getAPI } from '@/services/api';
import type { OrganizationSearchResult } from '@/services/api/party-search';
import {
  findOrganizationsByRorIds,
  searchOrganizations
} from '@/services/api/party-search';
import { searchRor } from '@/services/api/ror-search';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import type { OrganizationOption } from './organization-options';
import { mergeOrganizationOptions } from './organization-options';

/** Minimum trimmed query length before either search is issued. */
const MIN_QUERY_LENGTH = 3;

/** Debounce delay for the search input, in milliseconds. */
const SEARCH_DEBOUNCE_MS = 300;

/** Search results stay fresh for five minutes. */
const SEARCH_STALE_TIME = 5 * 60_000;

/** Result of {@link useOrganizationSearch}. */
export interface OrganizationSearchState {
  /** Deduplicated merged results of the stored and ROR searches. */
  options: OrganizationOption[];
  /** True when the public ROR search failed; stored results still apply. */
  rorUnavailable: boolean;
  /** True once a long enough query has been issued and both searches settled. */
  settled: boolean;
  /** Trimmed, debounced query used by the searches. */
  trimmedQuery: string;
}

/**
 * Search organizations for the combobox field.
 *
 * Debounces the raw query, then queries the public ROR registry and the stored
 * FHIR Organizations in parallel and resolves the returned ROR ids to stored
 * Organizations in one follow-up lookup. Results are merged by
 * {@link mergeOrganizationOptions}.
 *
 * @param query - Raw search input from the field.
 * @returns The merged options plus the request status flags.
 */
export function useOrganizationSearch(query: string): OrganizationSearchState {
  const trimmedQuery = useDebounce(query, SEARCH_DEBOUNCE_MS).trim();
  const enabled = trimmedQuery.length >= MIN_QUERY_LENGTH;

  const rorQuery = useQuery({
    queryKey: ['organization-search-ror', trimmedQuery],
    enabled,
    staleTime: SEARCH_STALE_TIME,
    queryFn: () => searchRor(trimmedQuery)
  });

  const localQuery = useQuery({
    queryKey: ['organization-search-local', trimmedQuery],
    enabled,
    staleTime: SEARCH_STALE_TIME,
    queryFn: async () => {
      const API = await getAPI();
      return searchOrganizations(API, trimmedQuery);
    }
  });

  const rorIds = useMemo(
    () => (rorQuery.data ?? []).map(entry => entry.rorId),
    [rorQuery.data]
  );

  const storedQuery = useQuery({
    queryKey: ['organization-search-stored', rorIds.join(',')],
    enabled: rorIds.length > 0,
    staleTime: SEARCH_STALE_TIME,
    queryFn: async () => {
      const API = await getAPI();
      return findOrganizationsByRorIds(API, rorIds);
    }
  });

  const options = useMemo(
    () =>
      mergeOrganizationOptions(
        localQuery.data ?? [],
        rorQuery.data ?? [],
        storedQuery.data ?? new Map<string, OrganizationSearchResult>()
      ),
    [localQuery.data, rorQuery.data, storedQuery.data]
  );

  return {
    options,
    rorUnavailable: rorQuery.isError,
    settled: enabled && !rorQuery.isFetching && !localQuery.isFetching,
    trimmedQuery
  };
}
