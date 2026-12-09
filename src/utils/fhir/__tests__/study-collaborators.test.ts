import type { Extension, ResearchStudy } from 'fhir/r4';
import { describe, expect, it } from 'vitest';
import { FhirExtensionUrls, FhirSystems } from '../extensions';
import {
  getStudyCollaborators,
  setStudyCollaborators
} from '../study-collaborators';

const collaboratorRole = (): Extension => ({
  url: 'role',
  valueCodeableConcept: {
    coding: [
      { system: FhirSystems.researchStudyPartyRole, code: 'collaborator' }
    ]
  }
});

const partyExtension = (reference: string): Extension => ({
  url: FhirExtensionUrls.researchAssociatedParty,
  extension: [
    collaboratorRole(),
    { url: 'party', valueReference: { reference } }
  ]
});

const unrelated: Extension = {
  url: FhirExtensionUrls.researchTargetParticipants,
  valueInteger: 50
};

const baseStudy = (): ResearchStudy => ({
  resourceType: 'ResearchStudy',
  status: 'active',
  extension: [unrelated]
});

describe('setStudyCollaborators', () => {
  it('writes one associatedParty extension per unique collaborator', () => {
    const result = setStudyCollaborators(baseStudy(), [
      { reference: 'Organization/org-1' },
      { reference: 'PractitionerRole/role-1' },
      { reference: 'Organization/org-1' }
    ]);

    expect(result.extension).toEqual([
      unrelated,
      partyExtension('Organization/org-1'),
      partyExtension('PractitionerRole/role-1')
    ]);
    const parties = (result.extension ?? [])
      .filter(e => e.url === FhirExtensionUrls.researchAssociatedParty)
      .map(e => e.extension?.find(s => s.url === 'party')?.valueReference);
    expect(parties).toEqual([
      { reference: 'Organization/org-1' },
      { reference: 'PractitionerRole/role-1' }
    ]);
  });

  it('replaces collaborator extensions and keeps unrelated ones', () => {
    const study: ResearchStudy = {
      ...baseStudy(),
      extension: [unrelated, partyExtension('Organization/old')]
    };

    const result = setStudyCollaborators(study, [
      { reference: 'Organization/new' }
    ]);

    expect(result.extension).toEqual([
      unrelated,
      partyExtension('Organization/new')
    ]);
  });

  it('rebuilds collaborator meta tags and keeps unrelated tags', () => {
    const study: ResearchStudy = {
      ...baseStudy(),
      meta: {
        tag: [
          { system: 'http://other.example/system', code: 'keep' },
          {
            system: FhirSystems.researchCollaboratorOrganization,
            code: 'stale'
          },
          {
            system: FhirSystems.researchCollaboratorPractitionerRole,
            code: 'stale-role'
          }
        ]
      }
    };

    const result = setStudyCollaborators(study, [
      { reference: 'Organization/org-1' },
      { reference: 'PractitionerRole/role-1' }
    ]);

    expect(result.meta?.tag).toEqual([
      { system: 'http://other.example/system', code: 'keep' },
      {
        system: FhirSystems.researchCollaboratorOrganization,
        code: 'org-1'
      },
      {
        system: FhirSystems.researchCollaboratorPractitionerRole,
        code: 'role-1'
      }
    ]);
  });

  it('does not mutate the input study', () => {
    const study = baseStudy();

    const result = setStudyCollaborators(study, [
      { reference: 'Organization/org-1' }
    ]);

    expect(result).not.toBe(study);
    expect(study.extension).toEqual([unrelated]);
    expect(study.meta).toBeUndefined();
  });
});

describe('getStudyCollaborators', () => {
  it('reads party references from the extension', () => {
    const study: ResearchStudy = {
      ...baseStudy(),
      extension: [
        unrelated,
        partyExtension('Organization/org-1'),
        partyExtension('PractitionerRole/role-1')
      ]
    };

    expect(getStudyCollaborators(study)).toEqual([
      { reference: 'Organization/org-1' },
      { reference: 'PractitionerRole/role-1' }
    ]);
  });

  it('ignores collaborator tags with no matching extension', () => {
    const study: ResearchStudy = {
      ...baseStudy(),
      meta: {
        tag: [
          {
            system: FhirSystems.researchCollaboratorOrganization,
            code: 'org-9'
          }
        ]
      }
    };

    expect(getStudyCollaborators(study)).toEqual([]);
  });

  it('ignores associatedParty extensions whose role is not collaborator', () => {
    const study: ResearchStudy = {
      ...baseStudy(),
      extension: [
        {
          url: FhirExtensionUrls.researchAssociatedParty,
          extension: [
            {
              url: 'role',
              valueCodeableConcept: {
                coding: [
                  {
                    system: FhirSystems.researchStudyPartyRole,
                    code: 'sponsor'
                  }
                ]
              }
            },
            {
              url: 'party',
              valueReference: { reference: 'Organization/other' }
            }
          ]
        }
      ]
    };

    expect(getStudyCollaborators(study)).toEqual([]);
  });
});
