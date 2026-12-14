'use client';

import { FhirSystems } from '@/utils/fhir/extensions';
import type { ResearchBatch } from '@/utils/fhir/research';
import { daysUntilBatch, toResearchBatch } from '@/utils/fhir/research';
import type { QueryClient } from '@tanstack/react-query';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import type { Bundle, PlanDefinition, ResearchStudy } from 'fhir/r4';
import type { ApiClient } from '../api';
import { apiRequest } from '../api-request';
import { studyJoinedCountPath } from './research-counts';
import { fetchResearcherRoles, type ResearcherRole } from './researcher-roles';
import { hydrateStudies } from './study-parties';

/** A study with its associated batches and computed metadata. */
export interface ResearchStudyWithBatches {
  study: ResearchStudy;
  batches: ResearchBatch[];
  /** Batch whose effectivePeriod contains today, or null. */
  currentBatch: ResearchBatch | null;
  /** Calendar days remaining in the current batch, 0 when no active batch. */
  daysRemaining: number;
}

/** Dashboard data for the researcher home view. */
export interface ResearcherDashboardData {
  studies: ResearchStudyWithBatches[];
  totalParticipants: number;
}

/**
 * Extracts the bare id from a canonical or reference string.
 *
 * @param value - Reference string, e.g. "PlanDefinition/batch-1".
 * @returns The bare id, or null when unparseable.
 */
function extractIdFromReference(value?: string): string | null {
  if (!value) return null;
  const parts = value.split('/').filter(Boolean);
  return parts.at(-1) ?? null;
}

/**
 * Parses the studies + batches bundle and participant count into dashboard
 * data.
 *
 * @param studiesBundle - Bundle with ResearchStudy (match) and PlanDefinition
 *   (include) entries.
 * @param participantCount - Total participant count from the study-joined
 *   `_summary=count` query.
 * @returns Typed dashboard data.
 */
export function parseResearcherDashboardBundle(
  studiesBundle: Bundle,
  participantCount: number
): ResearcherDashboardData {
  const today = format(new Date(), 'yyyy-MM-dd');
  const entries = studiesBundle.entry ?? [];

  const studies = entries
    .filter(
      (
        entry
      ): entry is (typeof entries)[number] & { resource: ResearchStudy } =>
        entry.resource?.resourceType === 'ResearchStudy'
    )
    .map(entry => {
      const study = entry.resource;
      const planDefinitions = entries
        .filter(
          (e): e is (typeof entries)[number] & { resource: PlanDefinition } =>
            e.resource?.resourceType === 'PlanDefinition'
        )
        .map(e => e.resource);

      const protocolRefs = study.protocol ?? [];
      const batchIds = protocolRefs
        .map(ref => extractIdFromReference(ref.reference))
        .filter((id): id is string => id !== null);

      const batches = batchIds
        .map(id => planDefinitions.find(p => p.id === id))
        .filter((p): p is PlanDefinition => p !== null)
        .map(plan => toResearchBatch(plan))
        .filter((batch): batch is ResearchBatch => batch !== null)
        .toSorted((a, b) => a.start.localeCompare(b.start));

      const currentBatch =
        batches.find(batch => today >= batch.start && today <= batch.end) ??
        null;

      return {
        study,
        batches,
        currentBatch,
        daysRemaining: currentBatch ? daysUntilBatch(currentBatch.end) : 0
      };
    });

  return { studies, totalParticipants: participantCount };
}

/**
 * Collects the bare ResearchStudy ids from a studies bundle.
 *
 * @param bundle - Bundle that may contain ResearchStudy entries.
 * @returns Study ids in bundle order, skipping entries without an id.
 */
function collectStudyIds(bundle: Bundle): string[] {
  return (bundle.entry ?? [])
    .filter(
      (entry): entry is typeof entry & { resource: ResearchStudy } =>
        entry.resource?.resourceType === 'ResearchStudy'
    )
    .map(entry => entry.resource.id)
    .filter(Boolean);
}

/** Include and page size shared by every dashboard study search. */
const STUDY_QUERY_SUFFIX = '&_include=ResearchStudy:protocol&_count=50';

/**
 * Merges several searchset bundles into one bundle.
 *
 * Entries are de-duplicated by `${resourceType}/${id}`; the first occurrence
 * wins so match entries keep precedence over later includes.
 *
 * @param bundles - Bundles to merge; undefined entries are ignored.
 * @returns A single searchset bundle with the merged entries.
 */
export function mergeStudyBundles(bundles: Array<Bundle | undefined>): Bundle {
  const seen = new Set<string>();
  const entries: NonNullable<Bundle['entry']> = [];

  for (const bundle of bundles) {
    for (const entry of bundle?.entry ?? []) {
      const resource = entry.resource;
      const key = resource?.resourceType
        ? `${resource.resourceType}/${resource.id ?? ''}`
        : undefined;
      if (key && seen.has(key)) continue;
      if (key) seen.add(key);
      entries.push(entry);
    }
  }

  return { resourceType: 'Bundle', type: 'searchset', entry: entries };
}

/**
 * Encodes a `_tag` token as `encodeURIComponent(system|code)`.
 *
 * @param system - The tag's code system URL.
 * @param code - The tag's code (a bare id).
 * @returns The URL-encoded tag token.
 */
function tagToken(system: string, code: string): string {
  return encodeURIComponent(`${system}|${code}`);
}

/**
 * Collects the distinct organization ids carried by the researcher roles.
 *
 * @param roles - The caller's researcher roles.
 * @returns Organization ids in first-seen order.
 */
function organizationIdsOf(roles: readonly ResearcherRole[]): string[] {
  const ids = roles.map(role => role.organizationId).filter(Boolean);
  return [...new Set(ids)];
}

/**
 * Builds the three dashboard study search paths for a researcher.
 *
 * Searches without ids are omitted: the sponsor search needs at least one
 * organization and the collaborator `_tag` search needs at least one tag.
 *
 * @param practitionerId - FHIR Practitioner id of the researcher.
 * @param roles - The caller's active researcher roles.
 * @returns The search paths to request in parallel.
 */
export function researcherStudySearchPaths(
  practitionerId: string,
  roles: readonly ResearcherRole[]
): string[] {
  const roleIds = roles.map(role => role.id);
  const organizationIds = organizationIdsOf(roles);

  const investigatorRefs = [
    ...roleIds.map(id => `PractitionerRole/${id}`),
    `Practitioner/${practitionerId}`
  ].join(',');

  const paths = [
    `/fhir/ResearchStudy?principalinvestigator=${investigatorRefs}${STUDY_QUERY_SUFFIX}`
  ];

  if (organizationIds.length > 0) {
    const sponsorRefs = organizationIds
      .map(id => `Organization/${id}`)
      .join(',');
    paths.push(
      `/fhir/ResearchStudy?sponsor=${sponsorRefs}${STUDY_QUERY_SUFFIX}`
    );
  }

  const collaboratorTags = [
    ...organizationIds.map(id =>
      tagToken(FhirSystems.researchCollaboratorOrganization, id)
    ),
    ...roleIds.map(id =>
      tagToken(FhirSystems.researchCollaboratorPractitionerRole, id)
    )
  ].join(',');

  if (collaboratorTags) {
    paths.push(
      `/fhir/ResearchStudy?_tag=${collaboratorTags}${STUDY_QUERY_SUFFIX}`
    );
  }

  return paths;
}

/**
 * Fetches the researcher dashboard data: studies with batches and total
 * participant count.
 *
 * The caller's researcher roles drive three parallel ResearchStudy searches
 * (principal investigator, sponsor, collaborator tags) whose bundles are
 * merged and de-duplicated by id. The participant total then comes from the
 * study-joined QuestionnaireResponse count across the merged study ids. No
 * count request is made when the researcher has no studies or when the caller
 * opts out of the total, since per-study counts already populate the cards.
 *
 * @param practitionerId - FHIR Practitioner id of the researcher.
 * @param options - Optional flags; `includeParticipantTotal: false` skips the
 *   aggregate study-joined count and reports `totalParticipants` as 0.
 * @returns React Query result with ResearcherDashboardData.
 */
/**
 * Fetches the researcher dashboard data and hydrates study party displays.
 *
 * @param practitionerId - FHIR Practitioner id of the researcher.
 * @param queryClient - TanStack query client used for directory hydration.
 * @param includeParticipantTotal - Whether to fetch the joined count.
 * @param client - Optional API client instance.
 * @returns Dashboard data with hydrated studies.
 */
export async function fetchResearcherDashboard(
  practitionerId: string,
  queryClient: QueryClient,
  includeParticipantTotal: boolean,
  client?: ApiClient
): Promise<ResearcherDashboardData> {
  const roles = await fetchResearcherRoles(practitionerId, client);

  const responses = await Promise.all(
    researcherStudySearchPaths(practitionerId, roles).map(path =>
      apiRequest<Bundle>('GET', path, { client })
    )
  );

  const studiesBundle = mergeStudyBundles(responses);
  const studyIds = collectStudyIds(studiesBundle);

  if (studyIds.length === 0) {
    const empty = parseResearcherDashboardBundle(studiesBundle, 0);
    return {
      ...empty,
      studies: await hydrateStudies(queryClient, empty.studies, client)
    };
  }

  if (!includeParticipantTotal) {
    const withoutTotal = parseResearcherDashboardBundle(studiesBundle, 0);
    return {
      ...withoutTotal,
      studies: await hydrateStudies(queryClient, withoutTotal.studies, client)
    };
  }

  const countResponse = await apiRequest<Bundle>(
    'GET',
    studyJoinedCountPath(studyIds),
    { client }
  );

  const data = parseResearcherDashboardBundle(
    studiesBundle,
    countResponse.total ?? 0
  );
  return {
    ...data,
    studies: await hydrateStudies(queryClient, data.studies, client)
  };
}

/**
 * Fetches the researcher dashboard data: studies with batches and total
 * participant count.
 *
 * The caller's researcher roles drive three parallel ResearchStudy searches
 * (principal investigator, sponsor, collaborator tags) whose bundles are
 * merged and de-duplicated by id. The participant total then comes from the
 * study-joined QuestionnaireResponse count across the merged study ids. No
 * count request is made when the researcher has no studies or when the caller
 * opts out of the total, since per-study counts already populate the cards.
 *
 * @param practitionerId - FHIR Practitioner id of the researcher.
 * @param options - Optional flags; `includeParticipantTotal: false` skips the
 *   aggregate study-joined count and reports `totalParticipants` as 0.
 * @returns React Query result with ResearcherDashboardData.
 */
export function useResearcherDashboard(
  practitionerId: string | undefined,
  options?: { includeParticipantTotal?: boolean }
) {
  const queryClient = useQueryClient();
  const includeParticipantTotal = options?.includeParticipantTotal ?? true;
  return useQuery({
    queryKey: ['researcher-dashboard', practitionerId, includeParticipantTotal],
    enabled: Boolean(practitionerId),
    staleTime: 5 * 60_000,
    queryFn: (): Promise<ResearcherDashboardData> => {
      if (!practitionerId) {
        throw new Error('Practitioner ID required');
      }
      return fetchResearcherDashboard(
        practitionerId,
        queryClient,
        includeParticipantTotal
      );
    }
  });
}
