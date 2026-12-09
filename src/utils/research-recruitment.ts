/**
 * Recruitment attribution helpers for research study links.
 *
 * A collaborating-org link carries `?org=<OrganizationId>`. The org is stored
 * per study only when it is the study's sponsor or one of its collaborating
 * organizations, so arbitrary values never overwrite a captured org.
 */

import type { ResearcherRole } from '@/services/api/researcher-roles';
import { getStudyCollaborators } from '@/utils/fhir/study-collaborators';
import type { ResearchStudy } from 'fhir/r4';

/** localStorage prefix for per-study recruitment organization ids. */
export const RECRUITMENT_STORAGE_PREFIX = 'konsulin_recruit_org_';

/**
 * Build the storage key for a study's recruitment organization.
 *
 * @param studyId - ResearchStudy id.
 * @returns The localStorage key.
 */
function recruitmentKey(studyId: string): string {
  return `${RECRUITMENT_STORAGE_PREFIX}${studyId}`;
}

/**
 * Read the `org` query parameter from a landing url.
 *
 * @param url - Landing page url.
 * @returns The raw org id, or null when absent.
 */
function readOrgFromUrl(url: string): string | null {
  return new URL(url).searchParams.get('org');
}

/**
 * Check whether an org id is the study sponsor.
 *
 * @param study - ResearchStudy to inspect.
 * @param organizationId - Raw Organization id.
 * @returns True when the study is sponsored by the organization.
 */
function isSponsor(study: ResearchStudy, organizationId: string): boolean {
  return study.sponsor?.reference === `Organization/${organizationId}`;
}

/**
 * Check whether an org id is a collaborating Organization of the study.
 *
 * PractitionerRole collaborators are ignored: recruitment attribution only
 * accepts organizations.
 *
 * @param study - ResearchStudy to inspect.
 * @param organizationId - Raw Organization id.
 * @returns True when the organization collaborates on the study.
 */
function isCollaboratingOrganization(
  study: ResearchStudy,
  organizationId: string
): boolean {
  const reference = `Organization/${organizationId}`;
  return getStudyCollaborators(study).some(
    collaborator => collaborator.reference === reference
  );
}

/**
 * Pick the recruitment organization for a researcher with several roles.
 *
 * Returns the first role organization that collaborates on the study. The
 * sponsor organization is excluded unless it also collaborates, because a
 * sponsor shares the plain link.
 *
 * @param study - ResearchStudy the researcher registers against.
 * @param roles - The researcher's roles, in priority order.
 * @returns The raw Organization id, or undefined when none collaborates.
 */
export function pickRecruitmentOrganization(
  study: ResearchStudy,
  roles: ResearcherRole[]
): string | undefined {
  for (const role of roles) {
    const organizationId = role.organizationId;
    if (organizationId && isCollaboratingOrganization(study, organizationId)) {
      return organizationId;
    }
  }
  return undefined;
}

/**
 * Capture the recruitment organization from a landing url.
 *
 * Stores the org under the study's key only when it is the study's sponsor or
 * a collaborating organization. Anything else is ignored and never overwrites
 * a stored org.
 *
 * @param url - Landing page url carrying `?org=`.
 * @param study - ResearchStudy the url points to.
 * @param storage - Storage-like object (localStorage in browsers).
 */
export function captureRecruitmentOrg(
  url: string,
  study: ResearchStudy,
  storage: Storage
): void {
  const organizationId = readOrgFromUrl(url);
  const studyId = study.id;
  if (!organizationId || !studyId) {
    return;
  }
  if (
    !isSponsor(study, organizationId) &&
    !isCollaboratingOrganization(study, organizationId)
  ) {
    return;
  }
  storage.setItem(recruitmentKey(studyId), organizationId);
}

/**
 * Read the stored recruitment organization for a study.
 *
 * @param storage - Storage-like object (localStorage in browsers).
 * @param studyId - ResearchStudy id.
 * @returns The raw org id, or null when absent.
 */
export function readRecruitmentOrg(
  storage: Storage,
  studyId: string
): string | null {
  return storage.getItem(recruitmentKey(studyId));
}
