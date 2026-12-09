import type { ResearchStudy } from 'fhir/r4';

/** The subset of a ResearchStudy needed to identify its principal investigator. */
type StudyParties = Pick<ResearchStudy, 'principalInvestigator'>;

/**
 * Check whether a FHIR reference points at a resource of the given type and id.
 *
 * @param reference - Reference string, possibly absolute.
 * @param resourceType - Expected resource type segment.
 * @param ids - Accepted bare ids.
 * @returns True when the reference type and id both match.
 */
function matchesReference(
  reference: string | undefined,
  resourceType: string,
  ids: string[]
): boolean {
  if (!reference || ids.length === 0) return false;
  const parts = reference.split('/').filter(Boolean);
  const id = parts.at(-1);
  const type = parts.at(-2);
  if (!id) return false;
  return type === resourceType && ids.includes(id);
}

/**
 * Decide whether the caller is the principal investigator of a study.
 *
 * Accepts the current `PractitionerRole/<roleId>` reference and the legacy
 * `Practitioner/<practitionerId>` reference.
 *
 * @param study - Study whose principalInvestigator reference is checked.
 * @param roleIds - Researcher PractitionerRole ids owned by the caller.
 * @param practitionerId - Bare Practitioner id of the caller, for legacy studies.
 * @returns True when the study's PI reference matches the caller.
 */
export function isStudyPrincipalInvestigator(
  study: StudyParties | null | undefined,
  roleIds: string[],
  practitionerId?: string
): boolean {
  const reference = study?.principalInvestigator?.reference;
  if (!reference) return false;
  if (matchesReference(reference, 'PractitionerRole', roleIds)) return true;
  return practitionerId
    ? matchesReference(reference, 'Practitioner', [practitionerId])
    : false;
}
