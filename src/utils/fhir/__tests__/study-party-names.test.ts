import type {
  Extension,
  Organization,
  Practitioner,
  PractitionerRole,
  ResearchStudy,
  Resource
} from 'fhir/r4';
import { describe, expect, it } from 'vitest';
import { FhirExtensionUrls, FhirSystems } from '../extensions';
import {
  collaboratorNames,
  hydrateStudyParties,
  studyPartyReferences,
  type StudyPartyDirectory
} from '../study-party-names';

const partyExtension = (reference: string): Extension => ({
  url: FhirExtensionUrls.researchAssociatedParty,
  extension: [
    {
      url: 'role',
      valueCodeableConcept: {
        coding: [
          { system: FhirSystems.researchStudyPartyRole, code: 'collaborator' }
        ]
      }
    },
    { url: 'party', valueReference: { reference } }
  ]
});

const makeStudy = (
  id: string,
  parties: {
    principalInvestigator?: string;
    sponsor?: string;
    collaborators?: string[];
  } = {}
): ResearchStudy => ({
  resourceType: 'ResearchStudy',
  id,
  status: 'active',
  ...(parties.principalInvestigator
    ? { principalInvestigator: { reference: parties.principalInvestigator } }
    : {}),
  ...(parties.sponsor ? { sponsor: { reference: parties.sponsor } } : {}),
  ...(parties.collaborators
    ? { extension: parties.collaborators.map(partyExtension) }
    : {})
});

const practitioner = (
  id: string,
  given: string[],
  family: string
): Practitioner => ({
  resourceType: 'Practitioner',
  id,
  name: [{ given, family }]
});

const role = (id: string, practitionerReference: string): PractitionerRole => ({
  resourceType: 'PractitionerRole',
  id,
  practitioner: { reference: practitionerReference }
});

const organization = (id: string, name: string): Organization => ({
  resourceType: 'Organization',
  id,
  name
});

const directory = (...resources: Resource[]): StudyPartyDirectory =>
  new Map(
    resources.map(resource => [
      `${resource.resourceType}/${resource.id}`,
      resource
    ])
  );

describe('studyPartyReferences', () => {
  it('collects PI, sponsor and collaborator references across studies', () => {
    const studies = [
      makeStudy('study-1', {
        principalInvestigator: 'PractitionerRole/role-1',
        sponsor: 'Organization/org-1',
        collaborators: ['Organization/org-1', 'PractitionerRole/role-2']
      }),
      makeStudy('study-2', {
        principalInvestigator: 'Practitioner/legacy-1',
        collaborators: ['Organization/org-2']
      })
    ];

    expect(studyPartyReferences(studies)).toEqual([
      'PractitionerRole/role-1',
      'Organization/org-1',
      'PractitionerRole/role-2',
      'Practitioner/legacy-1',
      'Organization/org-2'
    ]);
  });

  it('returns an empty list for studies without parties', () => {
    expect(studyPartyReferences([makeStudy('study-1')])).toEqual([]);
  });
});

describe('hydrateStudyParties', () => {
  it('sets PI display through the PractitionerRole practitioner name', () => {
    const study = makeStudy('study-1', {
      principalInvestigator: 'PractitionerRole/role-1'
    });
    const dir = directory(
      role('role-1', 'Practitioner/prac-1'),
      practitioner('prac-1', ['Ada'], 'Lovelace')
    );

    expect(hydrateStudyParties(study, dir).principalInvestigator?.display).toBe(
      'Ada Lovelace'
    );
  });

  it('sets PI display from a legacy direct Practitioner reference', () => {
    const study = makeStudy('study-1', {
      principalInvestigator: 'Practitioner/prac-1'
    });
    const dir = directory(practitioner('prac-1', ['Ada'], 'Lovelace'));

    expect(hydrateStudyParties(study, dir).principalInvestigator?.display).toBe(
      'Ada Lovelace'
    );
  });

  it('sets sponsor display from the Organization name', () => {
    const study = makeStudy('study-1', { sponsor: 'Organization/org-1' });
    const dir = directory(organization('org-1', 'Konsulin'));

    expect(hydrateStudyParties(study, dir).sponsor?.display).toBe('Konsulin');
  });

  it('leaves a display untouched when the reference does not resolve', () => {
    const study: ResearchStudy = {
      ...makeStudy('study-1', {
        principalInvestigator: 'PractitionerRole/role-1',
        sponsor: 'Organization/org-1'
      }),
      principalInvestigator: {
        reference: 'PractitionerRole/role-1',
        display: 'Stored lead'
      },
      sponsor: { reference: 'Organization/org-1', display: 'Stored sponsor' }
    };

    const hydrated = hydrateStudyParties(study, directory());

    expect(hydrated.principalInvestigator?.display).toBe('Stored lead');
    expect(hydrated.sponsor?.display).toBe('Stored sponsor');
  });

  it('does not mutate the input study', () => {
    const study = makeStudy('study-1', {
      principalInvestigator: 'PractitionerRole/role-1',
      sponsor: 'Organization/org-1'
    });
    const dir = directory(
      role('role-1', 'Practitioner/prac-1'),
      practitioner('prac-1', ['Ada'], 'Lovelace'),
      organization('org-1', 'Konsulin')
    );

    const hydrated = hydrateStudyParties(study, dir);

    expect(hydrated).not.toBe(study);
    expect(study.principalInvestigator?.display).toBeUndefined();
    expect(study.sponsor?.display).toBeUndefined();
  });
});

describe('collaboratorNames', () => {
  it('returns kind and resolved name in extension order', () => {
    const study = makeStudy('study-1', {
      collaborators: [
        'Organization/org-1',
        'PractitionerRole/role-1',
        'Practitioner/prac-2'
      ]
    });
    const dir = directory(
      organization('org-1', 'Konsulin'),
      role('role-1', 'Practitioner/prac-1'),
      practitioner('prac-1', ['Ada'], 'Lovelace'),
      practitioner('prac-2', ['Grace'], 'Hopper')
    );

    expect(collaboratorNames(study, dir)).toEqual([
      {
        reference: 'Organization/org-1',
        kind: 'organization',
        name: 'Konsulin'
      },
      {
        reference: 'PractitionerRole/role-1',
        kind: 'researcher',
        name: 'Ada Lovelace'
      },
      {
        reference: 'Practitioner/prac-2',
        kind: 'researcher',
        name: 'Grace Hopper'
      }
    ]);
  });

  it('resolves a text-only Practitioner name through its PractitionerRole', () => {
    const study = makeStudy('study-1', {
      collaborators: ['PractitionerRole/role-1']
    });
    const textOnly: Practitioner = {
      resourceType: 'Practitioner',
      id: 'prac-1',
      name: [{ text: 'Lamurian' }]
    };
    const dir = directory(role('role-1', 'Practitioner/prac-1'), textOnly);

    expect(collaboratorNames(study, dir)).toEqual([
      {
        reference: 'PractitionerRole/role-1',
        kind: 'researcher',
        name: 'Lamurian'
      }
    ]);
  });

  it('returns null names for unresolved references', () => {
    const study = makeStudy('study-1', {
      collaborators: ['Organization/missing', 'PractitionerRole/missing']
    });

    expect(collaboratorNames(study, directory())).toEqual([
      { reference: 'Organization/missing', kind: 'organization', name: null },
      {
        reference: 'PractitionerRole/missing',
        kind: 'researcher',
        name: null
      }
    ]);
  });
});
