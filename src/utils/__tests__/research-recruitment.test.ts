import { FhirExtensionUrls, FhirSystems } from '@/utils/fhir/extensions';
import type { Extension, ResearchStudy } from 'fhir/r4';
import { describe, expect, it } from 'vitest';
import {
  captureRecruitmentOrg,
  pickRecruitmentOrganization,
  readRecruitmentOrg,
  RECRUITMENT_STORAGE_PREFIX
} from '../research-recruitment';

function fakeStorage(): Storage {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    key: (index: number) => [...store.keys()][index] ?? null,
    get length() {
      return store.size;
    }
  } as unknown as Storage;
}

function collaboratorExtension(reference: string): Extension {
  return {
    url: FhirExtensionUrls.researchAssociatedParty,
    extension: [
      {
        url: 'role',
        valueCodeableConcept: {
          coding: [
            {
              system: FhirSystems.researchStudyPartyRole,
              code: 'collaborator'
            }
          ]
        }
      },
      { url: 'party', valueReference: { reference } }
    ]
  };
}

function makeStudy(
  options: { sponsor?: string; collaborators?: string[] } = {}
): ResearchStudy {
  return {
    resourceType: 'ResearchStudy',
    id: 'study-x',
    status: 'active',
    title: 'Study X',
    ...(options.sponsor
      ? { sponsor: { reference: `Organization/${options.sponsor}` } }
      : {}),
    ...(options.collaborators
      ? {
          extension: options.collaborators.map(collaboratorExtension)
        }
      : {})
  };
}

describe('pickRecruitmentOrganization', () => {
  it('returns the first researcher organization that collaborates on the study', () => {
    const study = makeStudy({
      sponsor: 'org-1',
      collaborators: ['Organization/org-3']
    });
    expect(
      pickRecruitmentOrganization(study, [
        { id: 'role-1', organizationId: 'org-2' },
        { id: 'role-2', organizationId: 'org-3' }
      ])
    ).toBe('org-3');
    expect(
      pickRecruitmentOrganization(study, [
        { id: 'role-1', organizationId: 'org-3' },
        { id: 'role-2', organizationId: 'org-1' }
      ])
    ).toBe('org-3');
  });

  it('returns undefined when none of the researcher organizations collaborates', () => {
    const study = makeStudy({
      sponsor: 'org-1',
      collaborators: ['Organization/org-2']
    });
    expect(
      pickRecruitmentOrganization(study, [
        { id: 'role-1', organizationId: 'org-1' },
        { id: 'role-2' },
        { id: 'role-3', organizationId: 'org-9' }
      ])
    ).toBeUndefined();
    expect(pickRecruitmentOrganization(study, [])).toBeUndefined();
  });
});

describe('captureRecruitmentOrg', () => {
  it('stores the sponsor organization', () => {
    const storage = fakeStorage();
    captureRecruitmentOrg(
      'https://konsulin.care/study?id=study-x&org=org-1',
      makeStudy({ sponsor: 'org-1' }),
      storage
    );
    expect(readRecruitmentOrg(storage, 'study-x')).toBe('org-1');
  });

  it('stores a collaborating organization', () => {
    const storage = fakeStorage();
    captureRecruitmentOrg(
      'https://konsulin.care/study?id=study-x&org=org-2',
      makeStudy({ sponsor: 'org-1', collaborators: ['Organization/org-2'] }),
      storage
    );
    expect(readRecruitmentOrg(storage, 'study-x')).toBe('org-2');
  });

  it('ignores an organization that is neither sponsor nor collaborator', () => {
    const storage = fakeStorage();
    captureRecruitmentOrg(
      'https://konsulin.care/study?id=study-x&org=org-9',
      makeStudy({ sponsor: 'org-1', collaborators: ['Organization/org-2'] }),
      storage
    );
    expect(readRecruitmentOrg(storage, 'study-x')).toBeNull();
  });

  it('ignores a collaborating PractitionerRole and never overwrites', () => {
    const storage = fakeStorage();
    captureRecruitmentOrg(
      'https://konsulin.care/study?id=study-x&org=role-1',
      makeStudy({ collaborators: ['PractitionerRole/role-1'] }),
      storage
    );
    expect(readRecruitmentOrg(storage, 'study-x')).toBeNull();

    captureRecruitmentOrg(
      'https://konsulin.care/study?id=study-x&org=org-2',
      makeStudy({ collaborators: ['Organization/org-2'] }),
      storage
    );
    captureRecruitmentOrg(
      'https://konsulin.care/study?id=study-x&org=org-9',
      makeStudy({ collaborators: ['Organization/org-2'] }),
      storage
    );
    expect(readRecruitmentOrg(storage, 'study-x')).toBe('org-2');
  });

  it('ignores a url without org and a study without id', () => {
    const storage = fakeStorage();
    captureRecruitmentOrg(
      'https://konsulin.care/study?id=study-x',
      makeStudy({ sponsor: 'org-1' }),
      storage
    );
    expect(readRecruitmentOrg(storage, 'study-x')).toBeNull();

    captureRecruitmentOrg(
      'https://konsulin.care/study?id=study-x&org=org-1',
      { ...makeStudy({ sponsor: 'org-1' }), id: undefined },
      storage
    );
    expect(storage.length).toBe(0);
  });

  it('keys storage through the recruitment prefix', () => {
    const storage = fakeStorage();
    captureRecruitmentOrg(
      'https://konsulin.care/study?id=study-x&org=org-1',
      makeStudy({ sponsor: 'org-1' }),
      storage
    );
    expect(storage.getItem(`${RECRUITMENT_STORAGE_PREFIX}study-x`)).toBe(
      'org-1'
    );
  });
});
