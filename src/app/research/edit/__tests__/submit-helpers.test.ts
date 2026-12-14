import { FhirExtensionUrls, FhirSystems } from '@/utils/fhir/extensions';
import { getStudyCollaborators } from '@/utils/fhir/study-collaborators';
import type { Bundle, PlanDefinition, ResearchStudy } from 'fhir/r4';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mapToFormData } from '../form-defaults';
import type { FormData } from '../research-form';
import {
  buildPlanEntries,
  buildStudyEntry,
  submitEditStudy
} from '../submit-helpers';

const { mockPost } = vi.hoisted(() => ({ mockPost: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() })
}));

vi.mock('react-toastify', () => ({
  toast: { success: vi.fn(), error: vi.fn() }
}));

vi.mock('@/services/api', () => ({
  getAPI: () => Promise.resolve({ post: mockPost, get: vi.fn() })
}));

beforeEach(() => {
  mockPost.mockReset();
  mockPost.mockResolvedValue({ data: {} });
});

function makeStudy(overrides?: Partial<ResearchStudy>): ResearchStudy {
  return {
    resourceType: 'ResearchStudy',
    id: 'study-1',
    title: 'Test Study',
    description: 'Desc',
    status: 'active',
    principalInvestigator: { reference: 'Practitioner/pi-1' },
    protocol: [{ reference: 'PlanDefinition/plan-1' }],
    period: { start: '2026-01-01', end: '2026-06-30' },
    ...overrides
  };
}

function makePlan(overrides?: Partial<PlanDefinition>): PlanDefinition {
  return {
    resourceType: 'PlanDefinition',
    id: 'plan-1',
    title: 'Batch 1',
    status: 'active',
    effectivePeriod: { start: '2026-01-01', end: '2026-03-31' },
    action: [{ definitionCanonical: 'Questionnaire/q1' }],
    ...overrides
  };
}

function makeBatch(
  overrides?: Partial<FormData['batches'][number]>
): FormData['batches'][number] {
  return {
    startDate: '2026-01-01',
    endDate: '2026-03-31',
    questionnaireIds: ['q1'],
    ...overrides
  };
}

describe('buildPlanEntries', () => {
  it('creates POST entry with urn:uuid fullUrl for new batch (no planId)', () => {
    const data: FormData = {
      title: 'Study',
      description: 'Desc',
      batches: [makeBatch()]
    };
    const result = buildPlanEntries(data, [undefined], [], []);

    expect(result.entries).toHaveLength(1);
    expect(result.entries[0].fullUrl).toMatch(/^urn:uuid:/);
    expect(result.entries[0].request).toEqual({
      method: 'POST',
      url: 'PlanDefinition'
    });
    expect(result.entries[0].resource).toMatchObject({
      resourceType: 'PlanDefinition',
      status: 'active'
    });
    expect(result.newPlanTempIds.size).toBe(1);
    expect(result.newPlanTempIds.get(0)).toBe(
      (result.entries[0].fullUrl as string).replace('urn:uuid:', '')
    );
  });

  it('creates PUT entry for modified existing batch', () => {
    const plan = makePlan();
    const batch = makeBatch({ startDate: '2026-02-01' }); // changed
    const data: FormData = {
      title: 'Study',
      description: 'Desc',
      batches: [batch]
    };
    const result = buildPlanEntries(data, ['plan-1'], [], [plan]);

    expect(result.entries).toHaveLength(1);
    expect(result.entries[0].request).toEqual({
      method: 'PUT',
      url: 'PlanDefinition/plan-1'
    });
    expect(result.entries[0].resource?.id).toBe('plan-1');
    expect(result.newPlanTempIds.size).toBe(0);
  });

  it('skips unmodified existing batch', () => {
    const plan = makePlan();
    const batch = makeBatch(); // same as plan
    const data: FormData = {
      title: 'Study',
      description: 'Desc',
      batches: [batch]
    };
    const result = buildPlanEntries(data, ['plan-1'], [], [plan]);

    expect(result.entries).toHaveLength(0);
    expect(result.newPlanTempIds.size).toBe(0);
  });

  it('skips locked batch', () => {
    const data: FormData = {
      title: 'Study',
      description: 'Desc',
      batches: [makeBatch()]
    };
    const result = buildPlanEntries(data, [undefined], [0], []);

    expect(result.entries).toHaveLength(0);
    expect(result.newPlanTempIds.size).toBe(0);
  });

  it('handles mix of new, modified, unmodified, and locked batches', () => {
    const plan1 = makePlan({ id: 'plan-1' });
    const plan2 = makePlan({
      id: 'plan-2',
      effectivePeriod: { start: '2026-04-01', end: '2026-06-30' },
      action: [{ definitionCanonical: 'Questionnaire/q2' }]
    });
    const data: FormData = {
      title: 'Study',
      description: 'Desc',
      batches: [
        makeBatch(), // batch 0: unmodified existing (plan-1)
        makeBatch({
          startDate: '2026-04-01',
          endDate: '2026-06-30',
          questionnaireIds: ['q2', 'q3']
        }), // batch 1: modified existing (plan-2) — added q3
        makeBatch({
          startDate: '2026-07-01',
          endDate: '2026-09-30',
          questionnaireIds: ['q4']
        }) // batch 2: new (no planId)
      ]
    };
    const result = buildPlanEntries(
      data,
      ['plan-1', 'plan-2', undefined],
      [], // nothing locked
      [plan1, plan2]
    );

    // batch 0: skipped (unmodified)
    // batch 1: PUT (modified)
    // batch 2: POST (new)
    expect(result.entries).toHaveLength(2);
    expect(result.entries[0].request).toEqual({
      method: 'PUT',
      url: 'PlanDefinition/plan-2'
    });
    expect(result.entries[1].fullUrl).toMatch(/^urn:uuid:/);
    expect(result.entries[1].request).toEqual({
      method: 'POST',
      url: 'PlanDefinition'
    });
    expect(result.newPlanTempIds.size).toBe(1);
    expect(result.newPlanTempIds.has(2)).toBe(true);
  });
});

describe('buildStudyEntry', () => {
  it('includes urn:uuid references for new batches', () => {
    const study = makeStudy({ protocol: [] });
    const data: FormData = {
      title: 'Study',
      description: 'Desc',
      batches: [
        makeBatch({
          startDate: '2026-01-01',
          endDate: '2026-03-31',
          questionnaireIds: ['q1']
        })
      ]
    };
    const tempIdMap = new Map([[0, 'temp-uuid-abc']]);

    const entry = buildStudyEntry(study, [undefined], tempIdMap, data);

    expect(entry.resource.protocol).toEqual([
      { reference: 'urn:uuid:temp-uuid-abc' }
    ]);
  });

  it('includes real references for existing batches', () => {
    const study = makeStudy();
    const data: FormData = {
      title: 'Study',
      description: 'Desc',
      batches: [makeBatch()]
    };

    const entry = buildStudyEntry(study, ['plan-1'], new Map(), data);

    expect(entry.resource.protocol).toEqual([
      { reference: 'PlanDefinition/plan-1' }
    ]);
  });

  it('handles mix of new and existing batch references', () => {
    const study = makeStudy({
      protocol: [{ reference: 'PlanDefinition/plan-1' }]
    });
    const data: FormData = {
      title: 'Study',
      description: 'Desc',
      batches: [
        makeBatch(),
        makeBatch({
          startDate: '2026-04-01',
          endDate: '2026-06-30',
          questionnaireIds: ['q2']
        })
      ]
    };
    const tempIdMap = new Map([[1, 'temp-uuid-def']]);

    const entry = buildStudyEntry(
      study,
      ['plan-1', undefined],
      tempIdMap,
      data
    );

    expect(entry.resource.protocol).toEqual([
      { reference: 'PlanDefinition/plan-1' },
      { reference: 'urn:uuid:temp-uuid-def' }
    ]);
  });

  it('keeps every existing ResearchStudy extension', () => {
    const existingExtension = [
      {
        url: 'https://example.org/fhir/StructureDefinition/cohort',
        valueString: 'cohort-a'
      }
    ];
    const study = makeStudy({ extension: existingExtension });
    const data: FormData = {
      title: 'Study',
      description: 'Desc',
      batches: [makeBatch()]
    };

    const entry = buildStudyEntry(study, ['plan-1'], new Map(), data);

    expect(entry.resource.extension).toContainEqual({
      url: 'https://example.org/fhir/StructureDefinition/cohort',
      valueString: 'cohort-a'
    });
  });

  it('sets the researchTargetParticipants extension from the form data', () => {
    const study = makeStudy({
      extension: [
        {
          url: 'https://example.org/fhir/StructureDefinition/cohort',
          valueString: 'cohort-a'
        }
      ]
    });
    const data: FormData = {
      title: 'Study',
      description: 'Desc',
      targetParticipants: 42,
      batches: [makeBatch()]
    };

    const entry = buildStudyEntry(study, ['plan-1'], new Map(), data);
    const target = (entry.resource.extension ?? []).find(
      ext =>
        ext.url ===
        'http://konsulin.care/fhir/StructureDefinition/researchTargetParticipants'
    );

    expect(target).toMatchObject({ valuePositiveInt: 42 });
    expect(entry.resource.extension).toContainEqual({
      url: 'https://example.org/fhir/StructureDefinition/cohort',
      valueString: 'cohort-a'
    });
  });

  it('preserves note[], sponsor and objective without writing displays', () => {
    const study = makeStudy({
      principalInvestigator: {
        reference: 'Practitioner/pi-1',
        display: 'Dr PI'
      },
      sponsor: {
        reference: 'Organization/org-1',
        display: 'Group One'
      },
      objective: [{ name: 'Original question' }],
      note: [{ text: 'First finding', authorString: 'Dr A' }],
      extension: [
        {
          url: 'https://example.org/fhir/StructureDefinition/cohort',
          valueString: 'cohort-a'
        }
      ]
    });
    const data: FormData = {
      title: 'Study',
      description: 'Desc',
      researchQuestion: 'Edited question',
      batches: [makeBatch()]
    };

    const entry = buildStudyEntry(study, ['plan-1'], new Map(), data);

    expect(entry.resource.note).toEqual([
      { text: 'First finding', authorString: 'Dr A' }
    ]);
    expect(entry.resource.sponsor).toEqual({
      reference: 'Organization/org-1'
    });
    expect(entry.resource.principalInvestigator).toEqual({
      reference: 'Practitioner/pi-1'
    });
    expect(entry.resource.objective?.[0]).toEqual({ name: 'Edited question' });
    expect(entry.resource.extension).toContainEqual({
      url: 'https://example.org/fhir/StructureDefinition/cohort',
      valueString: 'cohort-a'
    });
  });

  it('carries the edited question and ethics status', () => {
    const study = makeStudy({
      objective: [{ name: 'Original question' }],
      extension: [
        {
          url: 'http://konsulin.care/fhir/StructureDefinition/researchEthicsStatus',
          extension: [{ url: 'code', valueCode: 'applying' }]
        }
      ]
    });
    const data: FormData = {
      title: 'Study',
      description: 'Desc',
      researchQuestion: 'Edited question',
      ethicsStatus: 'approved',
      ethicsReference: 'approval-1',
      batches: [makeBatch()]
    };

    const entry = buildStudyEntry(study, ['plan-1'], new Map(), data);
    const ethics = (entry.resource.extension ?? []).find(
      ext =>
        ext.url ===
        'http://konsulin.care/fhir/StructureDefinition/researchEthicsStatus'
    );

    expect(entry.resource.objective?.[0]?.name).toBe('Edited question');
    expect(ethics?.extension).toContainEqual({
      url: 'code',
      valueCode: 'approved'
    });
    expect(ethics?.extension).toContainEqual({
      url: 'reference',
      valueString: 'approval-1'
    });
  });

  it('keeps stored contact, sponsor and collaborators when party keys are absent', () => {
    const study = makeStudy({
      contact: [
        { telecom: [{ system: 'email', value: 'stored@example.com' }] }
      ],
      sponsor: { reference: 'Organization/stored-org' },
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
                    code: 'collaborator'
                  }
                ]
              }
            },
            {
              url: 'party',
              valueReference: { reference: 'Organization/stored-collaborator' }
            }
          ]
        }
      ]
    });
    const data: FormData = {
      title: 'Study',
      description: 'Desc',
      batches: [makeBatch()]
    };

    const entry = buildStudyEntry(study, ['plan-1'], new Map(), data);

    expect(entry.resource.contact).toEqual(study.contact);
    expect(entry.resource.sponsor).toEqual(study.sponsor);
    expect(getStudyCollaborators(entry.resource)).toEqual([
      { reference: 'Organization/stored-collaborator' }
    ]);
  });

  it('writes edited contact, sponsor and collaborators with regenerated tags', () => {
    const study = makeStudy({
      contact: [{ telecom: [{ system: 'email', value: 'old@example.com' }] }],
      sponsor: { reference: 'Organization/old-org' },
      meta: { versionId: '2', tag: [{ system: 'keep-me', code: 'yes' }] }
    });
    const data: FormData = {
      title: 'Study',
      description: 'Desc',
      contactEmail: 'new@example.com',
      sponsorOrganizationId: 'new-org',
      collaboratorOrganizationIds: ['org-1'],
      collaboratorRoleIds: ['role-2'],
      batches: [makeBatch()]
    };

    const entry = buildStudyEntry(study, ['plan-1'], new Map(), data);

    expect(entry.resource.contact).toEqual([
      { telecom: [{ system: 'email', value: 'new@example.com' }] }
    ]);
    expect(entry.resource.sponsor).toEqual({
      reference: 'Organization/new-org'
    });
    expect(getStudyCollaborators(entry.resource)).toEqual([
      { reference: 'Organization/org-1' },
      { reference: 'PractitionerRole/role-2' }
    ]);
    expect(entry.resource.meta?.tag).toEqual([
      { system: 'keep-me', code: 'yes' },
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

  it('keeps the stored principal investigator when the form holds another role', () => {
    const study = makeStudy({
      principalInvestigator: { reference: 'PractitionerRole/stored-role' }
    });
    const data: FormData = {
      title: 'Study',
      description: 'Desc',
      principalInvestigatorRoleId: 'form-role',
      contactEmail: 'pi@example.com',
      sponsorOrganizationId: 'org-1',
      collaboratorRoleIds: [],
      collaboratorOrganizationIds: [],
      batches: [makeBatch()]
    };

    const entry = buildStudyEntry(study, ['plan-1'], new Map(), data);

    expect(entry.resource.principalInvestigator).toEqual({
      reference: 'PractitionerRole/stored-role'
    });
  });

  it('sets ifMatch from meta.versionId when present', () => {
    const study = makeStudy({ meta: { versionId: '3' } });
    const data: FormData = {
      title: 'Study',
      description: 'Desc',
      batches: [makeBatch()]
    };

    const entry = buildStudyEntry(study, ['plan-1'], new Map(), data);

    expect(entry.request).toEqual({
      method: 'PUT',
      url: 'ResearchStudy/study-1',
      ifMatch: 'W/"3"'
    });
  });

  it('omits ifMatch when the study has no versionId', () => {
    const study = makeStudy();
    const data: FormData = {
      title: 'Study',
      description: 'Desc',
      batches: [makeBatch()]
    };

    const entry = buildStudyEntry(study, ['plan-1'], new Map(), data);

    expect(entry.request).toEqual({
      method: 'PUT',
      url: 'ResearchStudy/study-1'
    });
  });

  it('writes objective as the research question then edited extra questions', () => {
    const study = makeStudy({
      objective: [{ name: 'Original question' }, { name: 'Old extra' }]
    });
    const data: FormData = {
      title: 'Study',
      description: 'Desc',
      researchQuestion: 'Edited question',
      extraQuestions: [
        { value: 'Extra one' },
        { value: '  ' },
        { value: 'Extra two' }
      ] as FormData['extraQuestions'],
      batches: [makeBatch()]
    };

    const entry = buildStudyEntry(study, ['plan-1'], new Map(), data);

    expect(entry.resource.objective).toEqual([
      { name: 'Edited question' },
      { name: 'Extra one' },
      { name: 'Extra two' }
    ]);
  });

  it('keeps stored objective[1..] when extraQuestions is undefined', () => {
    const study = makeStudy({
      objective: [{ name: 'Original question' }, { name: 'Stored extra' }]
    });
    const data: FormData = {
      title: 'Study',
      description: 'Desc',
      researchQuestion: 'Edited question',
      batches: [makeBatch()]
    };

    const entry = buildStudyEntry(study, ['plan-1'], new Map(), data);

    expect(entry.resource.objective).toEqual([
      { name: 'Edited question' },
      { name: 'Stored extra' }
    ]);
  });

  it('derives period from all batch dates', () => {
    const study = makeStudy();
    const data: FormData = {
      title: 'Study',
      description: 'Desc',
      batches: [
        makeBatch({ startDate: '2026-03-01', endDate: '2026-06-30' }),
        makeBatch({ startDate: '2026-01-01', endDate: '2026-09-30' })
      ]
    };

    const entry = buildStudyEntry(study, ['plan-1', 'plan-2'], new Map(), data);

    // period start = earliest start, period end = latest end
    expect(entry.resource.period).toEqual({
      start: '2026-01-01',
      end: '2026-09-30'
    });
  });
});

describe('submitEditStudy', () => {
  it('resolves the pending organization first, then posts plan and study entries without an organization entry', async () => {
    const organization = { key: 'new:org-1', name: 'New Organization' };
    mockPost.mockImplementation((path: string) =>
      Promise.resolve({
        data:
          path === '/api/v1/research/organizations'
            ? { resolved: { [organization.key]: 'org-77' } }
            : {}
      })
    );
    const data: FormData = {
      title: 'Study',
      description: 'Desc',
      sponsorOrganizationId: organization.key,
      collaboratorOrganizationIds: [organization.key],
      collaboratorRoleIds: [],
      newOrganizations: [organization],
      batches: [makeBatch()]
    };
    const push = vi.fn();

    await submitEditStudy({
      study: makeStudy({ protocol: [] }),
      planIds: [undefined],
      lockedBatchIndices: [],
      planDefinitions: [],
      data,
      router: { push } as unknown as ReturnType<
        typeof import('next/navigation').useRouter
      >,
      queryClient: {
        invalidateQueries: vi.fn().mockResolvedValue(undefined)
      } as unknown as import('@tanstack/react-query').QueryClient
    });

    expect(mockPost.mock.calls.map(([path]) => path)).toEqual([
      '/api/v1/research/organizations',
      '/fhir'
    ]);
    const [, bundle] = mockPost.mock.calls[1] as [string, Bundle];
    expect(bundle.type).toBe('transaction');

    const entries = bundle.entry ?? [];
    expect(
      entries.filter(entry => entry.resource?.resourceType === 'Organization')
    ).toEqual([]);

    const planEntry = entries.find(
      entry => entry.resource?.resourceType === 'PlanDefinition'
    );
    expect(planEntry?.request).toEqual({
      method: 'POST',
      url: 'PlanDefinition'
    });

    const studyEntry = entries.find(
      entry => entry.resource?.resourceType === 'ResearchStudy'
    );
    expect(studyEntry?.request).toEqual({
      method: 'PUT',
      url: 'ResearchStudy/study-1'
    });
    const studyResource = studyEntry?.resource as ResearchStudy;
    expect(studyResource.sponsor).toEqual({ reference: 'Organization/org-77' });
    expect(getStudyCollaborators(studyResource)).toEqual([
      { reference: 'Organization/org-77' }
    ]);
    expect(push).toHaveBeenCalledWith('/research');
  });

  describe('onPartiesResolved', () => {
    const organization = { key: 'new:org-1', name: 'New Organization' };
    const router = { push: vi.fn() } as unknown as ReturnType<
      typeof import('next/navigation').useRouter
    >;
    const queryClient = {
      invalidateQueries: vi.fn().mockResolvedValue(undefined)
    } as unknown as import('@tanstack/react-query').QueryClient;

    /** Answer the endpoint with a stored id and the bundle with `fhir`. */
    function answerEndpoint(fhir: () => Promise<{ data: unknown }>): void {
      mockPost.mockImplementation((path: string) =>
        path === '/api/v1/research/organizations'
          ? Promise.resolve({
              data: { resolved: { [organization.key]: 'org-77' } }
            })
          : fhir()
      );
    }

    /** Edit form data with or without a pending organization. */
    function dataOf(pending: boolean): FormData {
      return {
        title: 'Study',
        description: 'Desc',
        sponsorOrganizationId: pending ? organization.key : 'org-stored',
        collaboratorOrganizationIds: [],
        collaboratorRoleIds: [],
        newOrganizations: pending ? [organization] : [],
        batches: [makeBatch()]
      };
    }

    /** Submit the edit form with the given callback. */
    function submit(
      data: FormData,
      onPartiesResolved: (values: unknown) => void
    ): Promise<void> {
      return submitEditStudy({
        study: makeStudy({ protocol: [] }),
        planIds: [undefined],
        lockedBatchIndices: [],
        planDefinitions: [],
        data,
        router,
        queryClient,
        onPartiesResolved
      });
    }

    it('reports the resolved party ids before posting the study bundle', async () => {
      const order: string[] = [];
      answerEndpoint(() => {
        order.push('fhir');
        return Promise.resolve({ data: {} });
      });
      const onPartiesResolved = vi.fn(() => order.push('callback'));

      await submit(dataOf(true), onPartiesResolved);

      expect(onPartiesResolved).toHaveBeenCalledWith(
        expect.objectContaining({
          sponsorOrganizationId: 'org-77',
          newOrganizations: []
        })
      );
      expect(order).toEqual(['callback', 'fhir']);
    });

    it('reports the resolved party ids even when the study write fails', async () => {
      answerEndpoint(() => Promise.reject(new Error('write failed')));
      const onPartiesResolved = vi.fn();

      await submit(dataOf(true), onPartiesResolved);

      expect(onPartiesResolved).toHaveBeenCalledTimes(1);
      expect(onPartiesResolved).toHaveBeenCalledWith(
        expect.objectContaining({ sponsorOrganizationId: 'org-77' })
      );
    });

    it('does not call onPartiesResolved when no organization is pending', async () => {
      answerEndpoint(() => Promise.resolve({ data: {} }));
      const onPartiesResolved = vi.fn();

      await submit(dataOf(false), onPartiesResolved);

      expect(onPartiesResolved).not.toHaveBeenCalled();
      expect(mockPost.mock.calls.map(([path]) => path)).toEqual(['/fhir']);
    });
  });
});

describe('mapToFormData', () => {
  it('returns an empty newOrganizations list for a stored study', () => {
    const result = mapToFormData(
      makeStudy({ sponsor: { reference: 'Organization/org-1' } }),
      [makePlan()]
    );

    expect(result.newOrganizations).toEqual([]);
  });

  it('maps stored objective[1..] names into extraQuestions defaults', () => {
    const result = mapToFormData(
      makeStudy({
        objective: [
          { name: 'Main question?' },
          { name: 'Second question?' },
          { name: '  ' },
          { name: 'Third question?' }
        ]
      }),
      [makePlan()]
    );

    expect(result.researchQuestion).toBe('Main question?');
    expect(result.extraQuestions).toEqual([
      { value: 'Second question?' },
      { value: 'Third question?' }
    ]);
  });
});
