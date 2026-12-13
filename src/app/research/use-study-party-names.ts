'use client';

import { isPendingOrganizationId } from '@/app/research/pending-organization';
import {
  applyStudyParties,
  type StudyPartiesFormValues
} from '@/app/research/study-parties-schema';
import { getAPI } from '@/services/api';
import { DIRECTORY_STALE_TIME, fetchDirectory } from '@/services/api/directory';
import {
  collaboratorNames,
  hydrateStudyParties,
  studyPartyReferences,
  type StudyPartyDirectory
} from '@/utils/fhir/study-party-names';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ResearchStudy } from 'fhir/r4';
import { useMemo } from 'react';

/** Base study used to read the party references of the draft form. */
const DRAFT_STUDY: ResearchStudy = {
  resourceType: 'ResearchStudy',
  status: 'active'
};

/** Directory used before the lookup resolves and when it is skipped. */
const EMPTY_DIRECTORY: StudyPartyDirectory = new Map();

/** Names returned while nothing is resolved yet. */
const EMPTY_NAMES: Record<string, string> = {};

/**
 * Strip the resource type from a `Type/id` reference.
 * @param reference - FHIR reference string
 * @returns the bare id
 */
function bareId(reference: string): string {
  return reference.slice(reference.lastIndexOf('/') + 1);
}

/**
 * Draft study of the form with pending organizations left out.
 * @param values - live party form values
 * @returns a ResearchStudy carrying only stored party references
 */
function storedStudy(values: StudyPartiesFormValues): ResearchStudy {
  const sponsor = values.sponsorOrganizationId;
  return applyStudyParties(DRAFT_STUDY, {
    principalInvestigatorRoleId: values.principalInvestigatorRoleId ?? '',
    contactEmail: values.contactEmail ?? '',
    sponsorOrganizationId:
      sponsor && !isPendingOrganizationId(sponsor) ? sponsor : undefined,
    collaboratorRoleIds: values.collaboratorRoleIds ?? [],
    collaboratorOrganizationIds: (
      values.collaboratorOrganizationIds ?? []
    ).filter(id => !isPendingOrganizationId(id)),
    newOrganizations: []
  });
}

/**
 * Map the stored party references of a draft study to display names.
 *
 * Only references the directory resolves a name for are returned; pending
 * organizations have no stored resource and are never included.
 *
 * @param study - draft study carrying the form's party references
 * @param directory - resources keyed by `Type/id`
 * @returns bare id to display name
 */
function namesOf(
  study: ResearchStudy,
  directory: StudyPartyDirectory
): Record<string, string> {
  const names: Record<string, string> = {};
  const hydrated = hydrateStudyParties(study, directory);
  const sponsorReference = study.sponsor?.reference;
  const sponsorName = hydrated.sponsor?.display;
  if (sponsorReference && sponsorName) {
    names[bareId(sponsorReference)] = sponsorName;
  }
  for (const collaborator of collaboratorNames(study, directory)) {
    if (collaborator.name) {
      names[bareId(collaborator.reference)] = collaborator.name;
    }
  }
  return names;
}

/**
 * Resolve the display names of the stored study parties of a form.
 *
 * The lookup goes through the shared directory cache, so repeated renders and
 * form steps reuse already resolved resources. Nothing is requested while the
 * form carries no stored party: pending organizations have no stored resource.
 *
 * @param values - live party form values
 * @returns bare id to display name for the stored sponsor and collaborators
 */
export function useStudyPartyNames(
  values: StudyPartiesFormValues
): Record<string, string> {
  const queryClient = useQueryClient();
  const study = useMemo(() => storedStudy(values), [values]);
  const references = useMemo(() => studyPartyReferences([study]), [study]);
  const { data } = useQuery<StudyPartyDirectory>({
    queryKey: ['study-party-names', references],
    enabled: references.length > 0,
    staleTime: DIRECTORY_STALE_TIME,
    queryFn: async () => {
      const API = await getAPI();
      return fetchDirectory(queryClient, API, references);
    }
  });
  const directory =
    data && typeof data.get === 'function' ? data : EMPTY_DIRECTORY;

  return useMemo(
    () => (references.length === 0 ? EMPTY_NAMES : namesOf(study, directory)),
    [study, directory, references]
  );
}
