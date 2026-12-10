import { pendingOrganizationShape } from '@/app/research/pending-organization';
import {
  getStudyCollaborators,
  setStudyCollaborators
} from '@/utils/fhir/study-collaborators';
import type { ResearchStudy } from 'fhir/r4';
import { z } from 'zod';

/** Validation shape for the study parties step. */
export const studyPartiesShape = z.object({
  principalInvestigatorRoleId: z
    .string()
    .min(1, { message: 'principal_investigator_required' }),
  contactEmail: z.union([
    z.literal(''),
    z.email({ message: 'contact_email_invalid' })
  ]),
  sponsorOrganizationId: z.string().optional(),
  collaboratorRoleIds: z.array(z.string()).default([]),
  collaboratorOrganizationIds: z.array(z.string()).default([]),
  newOrganizations: z.array(pendingOrganizationShape).default([])
});

/** Form values for the study parties step. */
export type StudyPartiesFormValues = z.input<typeof studyPartiesShape>;

/**
 * Treat a pending organization as an opaque value for react-hook-form paths.
 * Without this the `newOrganizations` array becomes a second field-array path,
 * which widens the `useFieldArray<FormData>` result in the edit form to a
 * union of batch and organization rows.
 */
declare module 'react-hook-form' {
  interface OpaqueTypes {
    pendingOrganization: z.output<typeof pendingOrganizationShape>;
  }
}

const PRACTITIONER_ROLE_PREFIX = 'PractitionerRole/';
const ORGANIZATION_PREFIX = 'Organization/';
const URN_UUID_PREFIX = 'urn:uuid:';

/**
 * Build a reference for an organization form id.
 *
 * Ids starting with `urn:uuid:` are already full references and are written
 * verbatim. Any other id is a stored organization id and gets the
 * `Organization/` prefix.
 *
 * @param id - The organization id or urn:uuid reference
 * @returns the reference to store on the resource
 */
function organizationReference(id: string): string {
  return id.startsWith(URN_UUID_PREFIX) ? id : `${ORGANIZATION_PREFIX}${id}`;
}

/**
 * Extract the id from a reference with the given resource prefix.
 * @param reference - the reference string, possibly undefined
 * @param prefix - the resource prefix including the trailing slash
 * @returns the id, or undefined when the reference has another prefix
 */
function idFromReference(
  reference: string | undefined,
  prefix: string
): string | undefined {
  return reference?.startsWith(prefix)
    ? reference.slice(prefix.length)
    : undefined;
}

/**
 * Apply study party form values to a study, returning a new resource.
 *
 * The principal investigator is written as a PractitionerRole reference only
 * when an id is given. An empty contact email removes the contact, and an
 * empty sponsor id removes the sponsor. Collaborators are written through the
 * single collaborator writer, organizations first and then roles.
 *
 * @param study - the ResearchStudy to update
 * @param values - the party form values
 * @returns a new ResearchStudy with parties applied
 */
export function applyStudyParties(
  study: ResearchStudy,
  values: StudyPartiesFormValues
): ResearchStudy {
  const next: ResearchStudy = { ...study };

  const roleId = values.principalInvestigatorRoleId;
  if (roleId) {
    next.principalInvestigator = {
      reference: `${PRACTITIONER_ROLE_PREFIX}${roleId}`
    };
  }

  delete next.contact;
  if (values.contactEmail) {
    next.contact = [
      { telecom: [{ system: 'email', value: values.contactEmail }] }
    ];
  }

  delete next.sponsor;
  if (values.sponsorOrganizationId) {
    next.sponsor = {
      reference: organizationReference(values.sponsorOrganizationId)
    };
  }

  const organizationIds = (values.collaboratorOrganizationIds ?? []).filter(
    id => id !== ''
  );
  const roleIds = (values.collaboratorRoleIds ?? []).filter(id => id !== '');
  return setStudyCollaborators(next, [
    ...organizationIds.map(id => ({
      reference: organizationReference(id)
    })),
    ...roleIds.map(id => ({
      reference: `${PRACTITIONER_ROLE_PREFIX}${id}`
    }))
  ]);
}

/**
 * Map a stored study back to study party form values.
 *
 * Legacy Practitioner principal investigators and absent parties map to empty
 * values. Collaborators are read from the associatedParty extensions.
 *
 * @param study - the stored ResearchStudy
 * @returns form values for the study parties step
 */
export function partiesFromStudy(
  study: ResearchStudy
): z.output<typeof studyPartiesShape> {
  const contactEmail =
    study.contact
      ?.flatMap(contact => contact.telecom ?? [])
      .find(telecom => telecom.system === 'email')?.value ?? '';
  const collaborators = getStudyCollaborators(study);
  const collaboratorOrganizationIds: string[] = [];
  const collaboratorRoleIds: string[] = [];
  for (const collaborator of collaborators) {
    const organizationId = idFromReference(
      collaborator.reference,
      ORGANIZATION_PREFIX
    );
    if (organizationId) {
      collaboratorOrganizationIds.push(organizationId);
      continue;
    }
    const roleId = idFromReference(
      collaborator.reference,
      PRACTITIONER_ROLE_PREFIX
    );
    if (roleId) {
      collaboratorRoleIds.push(roleId);
    }
  }
  return {
    principalInvestigatorRoleId:
      idFromReference(
        study.principalInvestigator?.reference,
        PRACTITIONER_ROLE_PREFIX
      ) ?? '',
    contactEmail,
    sponsorOrganizationId: idFromReference(
      study.sponsor?.reference,
      ORGANIZATION_PREFIX
    ),
    collaboratorRoleIds,
    collaboratorOrganizationIds,
    newOrganizations: []
  };
}
