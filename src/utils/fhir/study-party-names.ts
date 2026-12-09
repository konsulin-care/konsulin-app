import { getStudyCollaborators } from '@/utils/fhir/study-collaborators';
import { mergeNames } from '@/utils/helper';
import type {
  Organization,
  Practitioner,
  PractitionerRole,
  ResearchStudy,
  Resource
} from 'fhir/r4';

/** A directory of resolved resources keyed by `Type/id`. */
export type StudyPartyDirectory = Map<string, Resource>;

/** A collaborator with its party kind and resolved display name. */
export interface StudyCollaboratorName {
  /** Reference of the form `Organization/<id>` or `PractitionerRole/<id>`. */
  reference: string;
  /** Whether the collaborator is an organization or a researcher. */
  kind: 'organization' | 'researcher';
  /** Resolved display name, or null when the reference does not resolve. */
  name: string | null;
}

/**
 * Normalize a FHIR reference to a `Type/id` directory key.
 * @param reference - FHIR reference string, absolute or relative.
 * @returns the directory key, or null when the reference has no id
 */
function toDirectoryKey(reference: string): string | null {
  const parts = reference.split('/').filter(Boolean);
  if (parts.length < 2) {
    return null;
  }
  const id = parts.at(-1);
  const type = parts.at(-2);
  return `${type}/${id}`;
}

/**
 * Narrow a resource to a Practitioner.
 * @param resource - candidate resource
 * @returns true when the resource is a Practitioner
 */
function isPractitioner(resource: Resource): resource is Practitioner {
  return resource.resourceType === 'Practitioner';
}

/**
 * Narrow a resource to a PractitionerRole.
 * @param resource - candidate resource
 * @returns true when the resource is a PractitionerRole
 */
function isPractitionerRole(resource: Resource): resource is PractitionerRole {
  return resource.resourceType === 'PractitionerRole';
}

/**
 * Narrow a resource to an Organization.
 * @param resource - candidate resource
 * @returns true when the resource is an Organization
 */
function isOrganization(resource: Resource): resource is Organization {
  return resource.resourceType === 'Organization';
}

/**
 * Look up a resource in the directory by reference.
 * @param directory - resources keyed by `Type/id`
 * @param reference - FHIR reference string
 * @returns the resource, or undefined when not in the directory
 */
function lookup(
  directory: StudyPartyDirectory,
  reference: string
): Resource | undefined {
  const key = toDirectoryKey(reference);
  return key ? directory.get(key) : undefined;
}

/**
 * Format a Practitioner's human name.
 * @param practitioner - the Practitioner resource
 * @returns the formatted name, or null when the Practitioner has no name
 */
function practitionerName(practitioner: Practitioner): string | null {
  const name = mergeNames(practitioner.name ?? []);
  return name === '-' || name === '' ? null : name;
}

/**
 * Resolve a practitioner name through a PractitionerRole or a Practitioner.
 *
 * Supports the current `PractitionerRole/<id>` reference and the legacy
 * direct `Practitioner/<id>` reference.
 *
 * @param directory - resources keyed by `Type/id`
 * @param reference - the candidate reference
 * @returns the resolved name, or null when the reference does not resolve
 */
function resolveResearcherName(
  directory: StudyPartyDirectory,
  reference: string
): string | null {
  const resource = lookup(directory, reference);
  if (!resource) {
    return null;
  }
  if (isPractitioner(resource)) {
    return practitionerName(resource);
  }
  if (isPractitionerRole(resource)) {
    const practitionerReference = resource.practitioner?.reference;
    if (!practitionerReference) {
      return null;
    }
    const practitioner = lookup(directory, practitionerReference);
    return practitioner && isPractitioner(practitioner)
      ? practitionerName(practitioner)
      : null;
  }
  return null;
}

/**
 * Resolve an Organization name.
 * @param directory - resources keyed by `Type/id`
 * @param reference - the Organization reference
 * @returns the organization name, or null when the reference does not resolve
 */
function resolveOrganizationName(
  directory: StudyPartyDirectory,
  reference: string
): string | null {
  const resource = lookup(directory, reference);
  if (!resource || !isOrganization(resource)) {
    return null;
  }
  return resource.name?.trim() ? resource.name : null;
}

/**
 * Collect the de-duplicated PI, sponsor and collaborator references.
 *
 * Order follows the studies, each study contributing its principal
 * investigator, sponsor and collaborators in extension order.
 *
 * @param studies - the ResearchStudies to inspect
 * @returns unique references, first occurrence wins
 */
export function studyPartyReferences(studies: ResearchStudy[]): string[] {
  const references = new Set<string>();
  for (const study of studies) {
    const principalInvestigator = study.principalInvestigator?.reference;
    if (principalInvestigator) {
      references.add(principalInvestigator);
    }
    const sponsor = study.sponsor?.reference;
    if (sponsor) {
      references.add(sponsor);
    }
    for (const collaborator of getStudyCollaborators(study)) {
      references.add(collaborator.reference);
    }
  }
  return [...references];
}

/**
 * Hydrate PI and sponsor displays from the directory, in memory only.
 *
 * The principal investigator resolves through its PractitionerRole's
 * practitioner, or through a legacy direct Practitioner reference; the sponsor
 * resolves to the Organization name. A display is changed only when it
 * resolves. View-only: never written back to the server.
 *
 * @param study - the ResearchStudy to hydrate
 * @param directory - resources keyed by `Type/id`
 * @returns a copy of the study with resolved displays, never the input
 */
export function hydrateStudyParties(
  study: ResearchStudy,
  directory: StudyPartyDirectory
): ResearchStudy {
  const principalInvestigatorReference = study.principalInvestigator?.reference;
  const principalInvestigatorName = principalInvestigatorReference
    ? resolveResearcherName(directory, principalInvestigatorReference)
    : null;
  const sponsorReference = study.sponsor?.reference;
  const sponsorName = sponsorReference
    ? resolveOrganizationName(directory, sponsorReference)
    : null;

  const hydrated: ResearchStudy = { ...study };
  if (principalInvestigatorName && study.principalInvestigator) {
    hydrated.principalInvestigator = {
      ...study.principalInvestigator,
      display: principalInvestigatorName
    };
  }
  if (sponsorName && study.sponsor) {
    hydrated.sponsor = { ...study.sponsor, display: sponsorName };
  }
  return hydrated;
}

/**
 * List a study's collaborators with kind and resolved name.
 *
 * @param study - the ResearchStudy to read
 * @param directory - resources keyed by `Type/id`
 * @returns one entry per collaborator in extension order
 */
export function collaboratorNames(
  study: ResearchStudy,
  directory: StudyPartyDirectory
): StudyCollaboratorName[] {
  return getStudyCollaborators(study).map(({ reference }) => {
    const kind = reference.startsWith('Organization/')
      ? 'organization'
      : 'researcher';
    const name =
      kind === 'organization'
        ? resolveOrganizationName(directory, reference)
        : resolveResearcherName(directory, reference);
    return { reference, kind, name };
  });
}
