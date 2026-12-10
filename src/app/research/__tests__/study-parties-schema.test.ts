import {
  applyStudyParties,
  partiesFromStudy,
  studyPartiesShape
} from '@/app/research/study-parties-schema';
import { FhirSystems } from '@/utils/fhir/extensions';
import { getStudyCollaborators } from '@/utils/fhir/study-collaborators';
import type { ResearchStudy } from 'fhir/r4';
import { describe, expect, it } from 'vitest';

const base: ResearchStudy = {
  resourceType: 'ResearchStudy',
  status: 'active'
};

const values = {
  principalInvestigatorRoleId: 'role-1',
  contactEmail: 'pi@example.com',
  sponsorOrganizationId: 'org-sponsor',
  collaboratorOrganizationIds: ['org-1'],
  collaboratorRoleIds: ['role-2']
};

describe('studyPartiesShape', () => {
  it('rejects an empty principal investigator and an invalid contact email', () => {
    const result = studyPartiesShape.safeParse({
      ...values,
      principalInvestigatorRoleId: '',
      contactEmail: 'not-an-email'
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const messages = result.error.issues.map(issue => issue.message);
      expect(messages).toContain('principal_investigator_required');
      expect(messages).toContain('contact_email_invalid');
    }
  });

  it('accepts an empty contact email and defaults collaborator arrays', () => {
    const parsed = studyPartiesShape.parse({
      principalInvestigatorRoleId: 'role-1',
      contactEmail: ''
    });

    expect(parsed.contactEmail).toBe('');
    expect(parsed.sponsorOrganizationId).toBeUndefined();
    expect(parsed.collaboratorRoleIds).toEqual([]);
    expect(parsed.collaboratorOrganizationIds).toEqual([]);
    expect(parsed.newOrganizations).toEqual([]);
  });

  it('keeps given pending organizations', () => {
    const pending = {
      key: 'new:abc',
      name: 'Example Org',
      country: 'Indonesia'
    };
    const parsed = studyPartiesShape.parse({
      principalInvestigatorRoleId: 'role-1',
      contactEmail: '',
      newOrganizations: [pending]
    });

    expect(parsed.newOrganizations).toEqual([pending]);
  });
});

describe('applyStudyParties', () => {
  it('writes the principal investigator, contact, sponsor and collaborators', () => {
    const result = applyStudyParties(base, values);

    expect(result.principalInvestigator).toEqual({
      reference: 'PractitionerRole/role-1'
    });
    expect(result.contact).toEqual([
      { telecom: [{ system: 'email', value: 'pi@example.com' }] }
    ]);
    expect(result.sponsor).toEqual({ reference: 'Organization/org-sponsor' });
    expect(getStudyCollaborators(result)).toEqual([
      { reference: 'Organization/org-1' },
      { reference: 'PractitionerRole/role-2' }
    ]);
    expect(result.meta?.tag).toEqual([
      {
        system: FhirSystems.researchCollaboratorOrganization,
        code: 'org-1'
      },
      {
        system: FhirSystems.researchCollaboratorPractitionerRole,
        code: 'role-2'
      }
    ]);
  });

  it('removes the contact and sponsor when their values are empty', () => {
    const filled = applyStudyParties(base, values);
    const cleared = applyStudyParties(filled, {
      ...values,
      contactEmail: '',
      sponsorOrganizationId: undefined
    });

    expect(cleared.contact).toBeUndefined();
    expect(cleared.sponsor).toBeUndefined();
  });

  it('writes urn:uuid ids verbatim as sponsor and collaborator references', () => {
    const result = applyStudyParties(base, {
      ...values,
      sponsorOrganizationId: 'urn:uuid:sponsor-1',
      collaboratorOrganizationIds: ['urn:uuid:org-2', 'org-3']
    });

    expect(result.sponsor).toEqual({ reference: 'urn:uuid:sponsor-1' });
    expect(getStudyCollaborators(result)).toEqual([
      { reference: 'urn:uuid:org-2' },
      { reference: 'Organization/org-3' },
      { reference: 'PractitionerRole/role-2' }
    ]);
  });
});

describe('partiesFromStudy', () => {
  it('returns the form values that applyStudyParties wrote', () => {
    expect(partiesFromStudy(applyStudyParties(base, values))).toEqual({
      ...values,
      newOrganizations: []
    });
  });

  it('maps a legacy Practitioner principal investigator to an empty role id', () => {
    const legacy: ResearchStudy = {
      ...base,
      principalInvestigator: { reference: 'Practitioner/prac-1' }
    };

    expect(partiesFromStudy(legacy).principalInvestigatorRoleId).toBe('');
  });
});
