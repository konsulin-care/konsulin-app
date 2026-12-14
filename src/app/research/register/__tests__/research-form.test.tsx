import { renderWithQuery } from '@/__tests__/react-test-utils';
import { FhirSystems } from '@/utils/fhir/extensions';
import { getStudyCollaborators } from '@/utils/fhir/study-collaborators';
import {
  getEthicsStatus,
  getSharesFindings,
  getWhoCanJoin
} from '@/utils/fhir/study-metadata';
import { renderHook, screen } from '@testing-library/react';
import type { Bundle, PlanDefinition, ResearchStudy } from 'fhir/r4';
import { useForm } from 'react-hook-form';
import { toast } from 'react-toastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  partiesDefaults,
  readAuthDefaults,
  usePartiesDefaults
} from '../register-form-state';
import { schema, submitStudy, type FormData } from '../research-form';
import {
  Step1,
  Step2,
  Step3,
  TitleStepMetadataProvider
} from '../research-form-steps';

afterEach(() => {
  localStorage.clear();
});

vi.mock('react-toastify', () => ({
  toast: { success: vi.fn(), error: vi.fn() }
}));

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});
vi.mock('@/context/auth/authContext', () => ({
  useAuth: () => ({
    state: {
      userInfo: {
        fhirId: 'test-practitioner-id',
        role_name: 'Researcher'
      }
    },
    isLoading: false
  })
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() })
}));

/** Minimal mock for UseFormRegister — returns an empty handler object. */
function mockRegister() {
  return vi.fn((name: string) => ({
    onChange: vi.fn(),
    onBlur: vi.fn(),
    ref: vi.fn(),
    name: name as never
  }));
}

const mockBatch = { startDate: '', endDate: '', questionnaireIds: [] };
const mockField = {
  id: '1',
  name: 'batches.0' as const,
  ...mockBatch
};

/** Endpoint that stores the pending study-party organizations. */
const ORGANIZATIONS_PATH = '/api/v1/research/organizations';

/**
 * Build a transaction API mock: a post that accepts the bundle, answers the
 * organizations endpoint with the given resolved ids, and a get returning no
 * stored organizations.
 * @param resolved - form key to stored Organization id answered by the endpoint
 * @returns the mocked API and its post mock
 */
function mockAPI(resolved: Record<string, string> = {}) {
  const post = vi.fn<
    (path: string, body: unknown) => Promise<{ data: unknown }>
  >(path =>
    Promise.resolve({ data: path === ORGANIZATIONS_PATH ? { resolved } : {} })
  );
  const get = vi.fn(() =>
    Promise.resolve({
      data: { resourceType: 'Bundle', type: 'searchset', entry: [] }
    })
  );
  return {
    API: { post, get } as unknown as Parameters<typeof submitStudy>[1],
    post
  };
}

/**
 * Read the transaction bundle posted to /fhir.
 * @param post - the API post mock
 * @returns the posted Bundle
 */
function postedBundle(post: ReturnType<typeof mockAPI>['post']): Bundle {
  const call = post.mock.calls.find(([path]) => path === '/fhir');
  return call?.[1] as unknown as Bundle;
}

/**
 * Read the ResearchStudy entry of a transaction bundle.
 * @param bundle - the posted Bundle
 * @returns the ResearchStudy resource
 */
function postedStudy(bundle: Bundle): ResearchStudy {
  const entry = (bundle.entry ?? []).find(
    item => item.resource?.resourceType === 'ResearchStudy'
  );
  return entry?.resource as unknown as ResearchStudy;
}

describe('register defaults', () => {
  it('reads the signed-in email and draft key', () => {
    expect(
      readAuthDefaults({
        userInfo: {
          fhirId: 'practitioner-1',
          organizationId: 'org-1',
          fullname: 'Dr. Sari',
          email: 'dr.sari@example.org'
        }
      })
    ).toEqual({
      userId: 'practitioner-1',
      organizationId: 'org-1',
      leadName: 'Dr. Sari',
      contactEmail: 'dr.sari@example.org',
      storageKey: 'research-form-practitioner-1'
    });
  });

  it('defaults the PI, contact and sponsor from the first role', () => {
    expect(
      partiesDefaults(
        [
          { id: 'role-1', organizationId: 'org-1' },
          { id: 'role-2', organizationId: 'org-2' }
        ],
        'dr.sari@example.org'
      )
    ).toEqual({
      principalInvestigatorRoleId: 'role-1',
      contactEmail: 'dr.sari@example.org',
      sponsorOrganizationId: 'org-1',
      collaboratorRoleIds: [],
      collaboratorOrganizationIds: []
    });
  });

  it('replaces a draft contact email with the signed-in email', () => {
    const roles = [{ id: 'role-1', organizationId: 'org-1' }];

    const { result } = renderHook(() => {
      const form = useForm<FormData>({
        defaultValues: { contactEmail: 'draft.contact@example.org' }
      });
      usePartiesDefaults(roles, 'dr.sari@example.org', form);
      return form;
    });

    expect(result.current.getValues('contactEmail')).toBe(
      'dr.sari@example.org'
    );
    expect(result.current.getValues('principalInvestigatorRoleId')).toBe(
      'role-1'
    );
  });
});

describe('schema - targetParticipants', () => {
  const validForm = {
    title: 'My Study',
    description: 'Study description',
    batches: [
      {
        startDate: '2024-01-01',
        endDate: '2024-02-01',
        questionnaireIds: ['q1']
      }
    ]
  };

  it('rejects a missing, zero, negative or fractional target', () => {
    for (const targetParticipants of [undefined, 0, -5, 1.5]) {
      const result = schema.safeParse({ ...validForm, targetParticipants });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(
          result.error.issues.some(issue => issue.message === 'target_required')
        ).toBe(true);
      }
    }
  });
});

describe('Step1 - Title & Description', () => {
  it('renders title input and description textarea', () => {
    renderWithQuery(<Step1 register={mockRegister()} errors={{}} />);

    expect(screen.getByLabelText(/title/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/description/i)).toBeInTheDocument();
  });

  it('labels the description field without (optional)', () => {
    renderWithQuery(<Step1 register={mockRegister()} errors={{}} />);

    expect(screen.getByText('Description')).toBeInTheDocument();
    expect(screen.queryByText(/optional/i)).not.toBeInTheDocument();
  });

  it('has no Back, Next, or Submit buttons', () => {
    renderWithQuery(<Step1 register={mockRegister()} errors={{}} />);

    expect(
      screen.queryByRole('button', { name: /back/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /next/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /submit/i })
    ).not.toBeInTheDocument();
  });

  it('is not a form element', () => {
    renderWithQuery(<Step1 register={mockRegister()} errors={{}} />);

    expect(screen.queryByRole('form')).not.toBeInTheDocument();
  });

  it('renders a number input labelled Target participants', () => {
    renderWithQuery(<Step1 register={mockRegister()} errors={{}} />);

    const input = screen.getByLabelText(/target participants/i);
    expect(input).toHaveAttribute('type', 'number');
    expect(input).toHaveAttribute('min', '1');
    expect(input).toHaveAttribute('inputMode', 'numeric');
  });
});

describe('Step2 - Questionnaire Selection', () => {
  it('renders From Library section and Upload Custom button', () => {
    renderWithQuery(
      <Step2
        libraryOptions={[]}
        selectedIds={[]}
        onSelect={vi.fn()}
        onOpenUploadDrawer={vi.fn()}
      />
    );

    expect(screen.getByText('Questionnaire Selection')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /upload custom questionnaire/i })
    ).toBeInTheDocument();
  });

  it('calls onOpenUploadDrawer when button is clicked', () => {
    const onOpenUploadDrawer = vi.fn();
    renderWithQuery(
      <Step2
        libraryOptions={[]}
        selectedIds={[]}
        onSelect={vi.fn()}
        onOpenUploadDrawer={onOpenUploadDrawer}
      />
    );

    const button = screen.getByRole('button', {
      name: /upload custom questionnaire/i
    });
    button.click();

    expect(onOpenUploadDrawer).toHaveBeenCalledTimes(1);
  });

  it('shows selected count when questionnaires are selected', () => {
    renderWithQuery(
      <Step2
        libraryOptions={[
          { code: 'phq2', name: 'PHQ-2', duration: null, category: null }
        ]}
        selectedIds={['phq2']}
        onSelect={vi.fn()}
        onOpenUploadDrawer={vi.fn()}
      />
    );

    expect(screen.getByText('Selected (1)')).toBeInTheDocument();
  });
});

describe('Step3 - Batch Configuration', () => {
  /** Renders Step3 with a single default batch field. */
  function renderStep3() {
    renderWithQuery(
      <Step3
        fields={[mockField]}
        errors={{}}
        batches={[mockBatch]}
        setValue={vi.fn()}
        onAddBatch={vi.fn()}
        onRemoveBatch={vi.fn()}
      />
    );
  }

  it('renders batch configuration heading and Add Batch button', () => {
    renderStep3();

    expect(screen.getByText(/batch configuration/i)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /add batch/i })
    ).toBeInTheDocument();
  });

  it('has no Back or Submit buttons', () => {
    renderStep3();

    expect(
      screen.queryByRole('button', { name: /back/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /submit/i })
    ).not.toBeInTheDocument();
  });

  it('renders date picker buttons for each batch', () => {
    renderStep3();

    expect(
      screen.getByRole('button', { name: /select start date/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /select end date/i })
    ).toBeInTheDocument();
  });
});

describe('Step1 - study metadata', () => {
  /** Renders Step1 with the metadata provider backed by a live form. */
  function MetadataHarness() {
    const { register, control } = useForm<FormData>({
      defaultValues: {
        title: '',
        researchQuestion: '',
        ethicsStatus: 'applying',
        sharesFindings: false
      }
    });
    return (
      <TitleStepMetadataProvider
        value={{ groupName: 'Klinik Sehat Jiwa', control }}
      >
        <Step1 register={register} errors={{}} />
      </TitleStepMetadataProvider>
    );
  }

  it('renders the metadata fields inside the title step', () => {
    renderWithQuery(<MetadataHarness />);

    expect(screen.getByLabelText('Research group')).toHaveValue(
      'Klinik Sehat Jiwa'
    );
    expect(screen.getByLabelText(/research question/i)).toBeInTheDocument();
    expect(screen.getByText('Ethics status')).toBeInTheDocument();
  });

  it('renders no metadata fields outside a metadata provider', () => {
    renderWithQuery(<Step1 register={mockRegister()} errors={{}} />);

    expect(screen.queryByLabelText('Research group')).not.toBeInTheDocument();
  });
});

describe('submitStudy', () => {
  const parties = {
    principalInvestigatorRoleId: 'role-1',
    contactEmail: 'dr.sari@example.org',
    sponsorOrganizationId: 'org-1',
    collaboratorRoleIds: ['role-2'],
    collaboratorOrganizationIds: ['org-2']
  };

  const batches: FormData['batches'] = [
    {
      startDate: '2024-01-01',
      endDate: '2024-02-01',
      questionnaireIds: ['q1']
    },
    {
      startDate: '2024-03-01',
      endDate: '2024-04-01',
      questionnaireIds: ['q2']
    },
    {
      startDate: '2024-05-01',
      endDate: '2024-06-01',
      questionnaireIds: ['q3']
    }
  ];

  it('resolves the pending organization first, then posts plan and study entries without an organization entry', async () => {
    const { API, post } = mockAPI({ 'ror:05xyzab34': 'ror-05xyzab34' });
    const router = {
      push: vi.fn()
    } as unknown as Parameters<typeof submitStudy>[0]['router'];
    const storageKey = 'research-form-test-user';
    localStorage.setItem(storageKey, 'stale data');
    const data: FormData = {
      title: 'My Study',
      description: 'Study description',
      targetParticipants: 120,
      principalInvestigatorRoleId: 'role-1',
      contactEmail: 'dr.sari@example.org',
      sponsorOrganizationId: 'ror:05xyzab34',
      collaboratorRoleIds: [],
      collaboratorOrganizationIds: [],
      newOrganizations: [
        {
          key: 'ror:05xyzab34',
          name: 'Pending Institute',
          rorId: '05xyzab34'
        }
      ],
      batches
    };

    await submitStudy(
      {
        data,
        storageKey,
        router,
        tToast: key => key
      },
      API
    );

    expect(post.mock.calls.map(([path]) => path)).toEqual([
      '/api/v1/research/organizations',
      '/fhir'
    ]);
    expect(post.mock.calls[0][1]).toEqual({
      organizations: [
        { key: 'ror:05xyzab34', name: 'Pending Institute', rorId: '05xyzab34' }
      ]
    });
    const bundle = postedBundle(post);
    expect(bundle).toMatchObject({
      resourceType: 'Bundle',
      type: 'transaction'
    });

    const entries = bundle.entry ?? [];
    expect(
      entries.filter(entry => entry.resource?.resourceType === 'Organization')
    ).toEqual([]);

    const planEntries = entries.filter(
      entry => entry.resource?.resourceType === 'PlanDefinition'
    );
    expect(planEntries).toHaveLength(3);
    expect(
      planEntries.map(entry => (entry.resource as PlanDefinition).title)
    ).toEqual(['Batch 1', 'Batch 2', 'Batch 3']);
    for (const entry of planEntries) {
      expect(entry.fullUrl).toMatch(/^urn:uuid:/);
      expect(entry.request).toEqual({ method: 'POST', url: 'PlanDefinition' });
    }

    const studyEntry = entries.find(
      entry => entry.resource?.resourceType === 'ResearchStudy'
    );
    expect(studyEntry?.request).toEqual({
      method: 'POST',
      url: 'ResearchStudy'
    });
    const study = postedStudy(bundle);
    expect(study.protocol?.map(ref => ref.reference)).toEqual(
      planEntries.map(entry => entry.fullUrl)
    );
    expect(study.sponsor).toEqual({ reference: 'Organization/ror-05xyzab34' });

    expect(localStorage.getItem(storageKey)).toBeNull();
    expect(toast.success).toHaveBeenCalledWith('research_create_success');
    expect(router.push).toHaveBeenCalledWith('/');
  });

  describe('onPartiesResolved', () => {
    const pending = {
      key: 'ror:05xyzab34',
      name: 'Pending Institute',
      rorId: '05xyzab34'
    };
    const router = {
      push: vi.fn()
    } as unknown as Parameters<typeof submitStudy>[0]['router'];

    /** Register form data with or without a pending sponsor. */
    function dataOf(hasPending: boolean): FormData {
      return {
        title: 'My Study',
        description: 'Study description',
        targetParticipants: 10,
        principalInvestigatorRoleId: 'role-1',
        sponsorOrganizationId: hasPending ? pending.key : 'org-stored',
        collaboratorRoleIds: [],
        collaboratorOrganizationIds: [],
        newOrganizations: hasPending ? [pending] : [],
        batches
      };
    }

    it('reports the resolved party ids before posting the study bundle', async () => {
      const { API, post } = mockAPI({ [pending.key]: 'ror-05xyzab34' });
      const order: string[] = [];
      post.mockImplementation(path => {
        order.push(path);
        return Promise.resolve({
          data:
            path === ORGANIZATIONS_PATH
              ? { resolved: { [pending.key]: 'ror-05xyzab34' } }
              : {}
        });
      });
      const onPartiesResolved = vi.fn(() => order.push('callback'));

      await submitStudy(
        {
          data: dataOf(true),
          storageKey: 'research-form-callback-user',
          router,
          tToast: key => key,
          onPartiesResolved
        },
        API
      );

      expect(onPartiesResolved).toHaveBeenCalledWith(
        expect.objectContaining({
          sponsorOrganizationId: 'ror-05xyzab34',
          newOrganizations: []
        })
      );
      expect(order).toEqual([ORGANIZATIONS_PATH, 'callback', '/fhir']);
    });

    it('reports the resolved party ids even when the study write fails', async () => {
      const { API, post } = mockAPI({ [pending.key]: 'ror-05xyzab34' });
      post.mockImplementation(path =>
        path === ORGANIZATIONS_PATH
          ? Promise.resolve({
              data: { resolved: { [pending.key]: 'ror-05xyzab34' } }
            })
          : Promise.reject(new Error('write failed'))
      );
      const onPartiesResolved = vi.fn();

      await expect(
        submitStudy(
          {
            data: dataOf(true),
            storageKey: 'research-form-callback-fail-user',
            router,
            tToast: key => key,
            onPartiesResolved
          },
          API
        )
      ).rejects.toThrow('write failed');

      expect(onPartiesResolved).toHaveBeenCalledTimes(1);
      expect(onPartiesResolved).toHaveBeenCalledWith(
        expect.objectContaining({ sponsorOrganizationId: 'ror-05xyzab34' })
      );
    });
  });

  it('dedupes duplicate questionnaire ids within a batch', async () => {
    const { API, post } = mockAPI();
    const router = {
      push: vi.fn()
    } as unknown as Parameters<typeof submitStudy>[0]['router'];
    const data: FormData = {
      title: 'My Study',
      description: 'Study description',
      targetParticipants: 10,
      batches: [
        {
          startDate: '2024-01-01',
          endDate: '2024-02-01',
          questionnaireIds: ['q1', 'q1', 'q2']
        }
      ]
    };

    await submitStudy(
      {
        data,
        storageKey: 'research-form-dedupe-test-user',
        router,
        tToast: key => key
      },
      API
    );

    const bundle = postedBundle(post);
    const plan = (bundle.entry ?? []).find(
      entry => entry.resource?.resourceType === 'PlanDefinition'
    )?.resource as PlanDefinition;
    expect(plan.action?.map(item => item.definitionCanonical)).toEqual([
      'Questionnaire/q1',
      'Questionnaire/q2'
    ]);
  });

  it('posts a ResearchStudy with the target participants extension', async () => {
    const { API, post } = mockAPI();
    const router = {
      push: vi.fn()
    } as unknown as Parameters<typeof submitStudy>[0]['router'];
    const data: FormData = {
      title: 'My Study',
      description: 'Study description',
      targetParticipants: 120,
      batches: [
        {
          startDate: '2024-01-01',
          endDate: '2024-02-01',
          questionnaireIds: ['q1']
        }
      ]
    };

    await submitStudy(
      {
        data,
        storageKey: 'research-form-target-test-user',
        router,
        tToast: key => key
      },
      API
    );

    const study = postedStudy(postedBundle(post));
    const extension = (
      study.extension as Array<{
        url: string;
        valuePositiveInt?: number;
      }>
    ).find(
      item =>
        item.url ===
        'http://konsulin.care/fhir/StructureDefinition/researchTargetParticipants'
    );
    expect(extension?.valuePositiveInt).toBe(120);
  });

  it('posts the metadata and study parties without display fields', async () => {
    const { API, post } = mockAPI();
    const router = {
      push: vi.fn()
    } as unknown as Parameters<typeof submitStudy>[0]['router'];
    const data: FormData = {
      title: 'My Study',
      description: 'Study description',
      researchQuestion: 'Does sleep help?',
      whoCanJoin: 'Adults 18+',
      ethicsStatus: 'approved',
      ethicsReference: 'EC-42',
      sharesFindings: true,
      ...parties,
      batches: [
        {
          startDate: '2024-01-01',
          endDate: '2024-02-01',
          questionnaireIds: ['q1']
        }
      ]
    };

    await submitStudy(
      {
        data,
        storageKey: 'research-form-metadata-test-user',
        router,
        tToast: key => key
      },
      API
    );

    const study = postedStudy(postedBundle(post));

    expect(study.objective?.[0]?.name).toBe('Does sleep help?');
    expect(study.principalInvestigator).toEqual({
      reference: 'PractitionerRole/role-1'
    });
    expect(study.contact).toEqual([
      { telecom: [{ system: 'email', value: 'dr.sari@example.org' }] }
    ]);
    expect(study.sponsor).toEqual({ reference: 'Organization/org-1' });
    expect(getStudyCollaborators(study)).toEqual([
      { reference: 'Organization/org-2' },
      { reference: 'PractitionerRole/role-2' }
    ]);
    expect(study.meta?.tag).toEqual(
      expect.arrayContaining([
        {
          system: FhirSystems.researchCollaboratorOrganization,
          code: 'org-2'
        },
        {
          system: FhirSystems.researchCollaboratorPractitionerRole,
          code: 'role-2'
        }
      ])
    );
    expect(study.principalInvestigator?.display).toBeUndefined();
    expect(study.sponsor?.display).toBeUndefined();
    expect(getEthicsStatus(study)).toEqual({
      code: 'approved',
      reference: 'EC-42'
    });
    expect(getWhoCanJoin(study)).toBe('Adults 18+');
    expect(getSharesFindings(study)).toBe(true);
  });

  it('posts the research question followed by the non-blank extra questions', async () => {
    const { API, post } = mockAPI();
    const router = {
      push: vi.fn()
    } as unknown as Parameters<typeof submitStudy>[0]['router'];
    const data: FormData = {
      title: 'My Study',
      description: 'Study description',
      researchQuestion: 'Does sleep help?',
      // @type form input values are plain rows; the resolver brands them
      extraQuestions: [
        { value: 'How long?' },
        { value: '   ' },
        { value: 'Who benefits?' }
      ] as FormData['extraQuestions'],
      batches: [
        {
          startDate: '2024-01-01',
          endDate: '2024-02-01',
          questionnaireIds: ['q1']
        }
      ]
    };

    await submitStudy(
      {
        data,
        storageKey: 'research-form-questions-test-user',
        router,
        tToast: key => key
      },
      API
    );

    const study = postedStudy(postedBundle(post));
    expect(study.objective?.map(item => item.name)).toEqual([
      'Does sleep help?',
      'How long?',
      'Who benefits?'
    ]);
  });

  it('posts no sponsor when no sponsor is selected', async () => {
    const { API, post } = mockAPI();
    const router = {
      push: vi.fn()
    } as unknown as Parameters<typeof submitStudy>[0]['router'];
    const data: FormData = {
      title: 'My Study',
      researchQuestion: 'Does sleep help?',
      ethicsStatus: 'applying',
      sharesFindings: false,
      principalInvestigatorRoleId: 'role-1',
      contactEmail: 'dr.solo@example.org',
      batches: [
        {
          startDate: '2024-01-01',
          endDate: '2024-02-01',
          questionnaireIds: ['q1']
        }
      ]
    };

    await submitStudy(
      {
        data,
        storageKey: 'research-form-no-org-test-user',
        router,
        tToast: key => key
      },
      API
    );

    const study = postedStudy(postedBundle(post));
    expect(study.sponsor).toBeUndefined();
  });
});
