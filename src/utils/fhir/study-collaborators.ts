import { FhirExtensionUrls, FhirSystems } from '@/utils/fhir/extensions';
import type { Coding, Extension, Reference, ResearchStudy } from 'fhir/r4';

/** A study collaborator, referencing an Organization or PractitionerRole. */
export interface StudyCollaborator {
  /** Reference of the form `Organization/<id>` or `PractitionerRole/<id>`. */
  reference: string;
}

const COLLABORATOR_CODE = 'collaborator';

const COLLABORATOR_SYSTEMS: ReadonlySet<string> = new Set([
  FhirSystems.researchCollaboratorOrganization,
  FhirSystems.researchCollaboratorPractitionerRole
]);

/** Sub-extension URLs of the associatedParty extension. */
const ROLE_URL = 'role';
const PARTY_URL = 'party';

/**
 * Check whether an associatedParty extension carries the collaborator role.
 * @param extension - the associatedParty extension
 * @returns true when a collaborator-role coding is present
 */
function isCollaboratorExtension(extension: Extension): boolean {
  return (
    extension.extension?.some(
      sub =>
        sub.url === ROLE_URL &&
        (sub.valueCodeableConcept?.coding ?? []).some(
          coding =>
            coding.system === FhirSystems.researchStudyPartyRole &&
            coding.code === COLLABORATOR_CODE
        )
    ) ?? false
  );
}

/**
 * Read the party reference held by an associatedParty extension.
 * @param extension - the associatedParty extension
 * @returns the reference string, or undefined when absent
 */
function readPartyReference(extension: Extension): string | undefined {
  return extension.extension?.find(sub => sub.url === PARTY_URL)?.valueReference
    ?.reference;
}

/**
 * Build the tag system for a collaborator reference, if supported.
 * @param reference - the collaborator reference
 * @returns the code system URL, or undefined when the type is unsupported
 */
function tagSystemFor(reference: string): string | undefined {
  if (reference.startsWith('Organization/')) {
    return FhirSystems.researchCollaboratorOrganization;
  }
  if (reference.startsWith('PractitionerRole/')) {
    return FhirSystems.researchCollaboratorPractitionerRole;
  }
  return undefined;
}

/**
 * Build one associatedParty extension for a collaborator reference.
 * @param reference - the collaborator reference
 * @returns the associatedParty extension without a display
 */
function buildPartyExtension(reference: string): Extension {
  const party: Reference = { reference };
  return {
    url: FhirExtensionUrls.researchAssociatedParty,
    extension: [
      {
        url: ROLE_URL,
        valueCodeableConcept: {
          coding: [
            {
              system: FhirSystems.researchStudyPartyRole,
              code: COLLABORATOR_CODE
            }
          ]
        }
      },
      { url: PARTY_URL, valueReference: party }
    ]
  };
}

/**
 * Build the collaborator meta tags for the given references.
 * @param references - collaborator references
 * @returns one coding per supported reference with the bare id as code
 */
function buildCollaboratorTags(references: string[]): Coding[] {
  const tags: Coding[] = [];
  for (const reference of references) {
    const system = tagSystemFor(reference);
    if (!system) {
      continue;
    }
    tags.push({ system, code: reference.slice(reference.indexOf('/') + 1) });
  }
  return tags;
}

/**
 * Replace a study's collaborators in the extension and regenerate meta tags.
 *
 * Drops every collaborator-role associatedParty extension and every coding of
 * the collaborator tag systems, keeping everything unrelated. Appends one
 * extension per unique reference. Returns a new study; the input is not
 * mutated.
 *
 * @param study - the ResearchStudy to update
 * @param collaborators - the collaborators to write
 * @returns a new ResearchStudy with extensions and tags applied
 */
export function setStudyCollaborators(
  study: ResearchStudy,
  collaborators: StudyCollaborator[]
): ResearchStudy {
  const references = [
    ...new Set(collaborators.map(collaborator => collaborator.reference))
  ];
  const others =
    study.extension?.filter(
      extension =>
        !(
          extension.url === FhirExtensionUrls.researchAssociatedParty &&
          isCollaboratorExtension(extension)
        )
    ) ?? [];
  const extensions = [
    ...others,
    ...references.map(reference => buildPartyExtension(reference))
  ];
  const otherTags =
    study.meta?.tag?.filter(
      tag => tag.system === undefined || !COLLABORATOR_SYSTEMS.has(tag.system)
    ) ?? [];
  return {
    ...study,
    extension: extensions,
    meta: {
      ...study.meta,
      tag: [...otherTags, ...buildCollaboratorTags(references)]
    }
  };
}

/**
 * Read a study's collaborators from the associatedParty extensions.
 *
 * The extension is the source of truth; collaborator tags without a matching
 * extension are ignored.
 *
 * @param study - the ResearchStudy to read
 * @returns the collaborator references in extension order
 */
export function getStudyCollaborators(
  study: ResearchStudy
): StudyCollaborator[] {
  return (study.extension ?? [])
    .filter(
      extension =>
        extension.url === FhirExtensionUrls.researchAssociatedParty &&
        isCollaboratorExtension(extension)
    )
    .map(extension => readPartyReference(extension))
    .filter((reference): reference is string => reference !== undefined)
    .map(reference => ({ reference }));
}
