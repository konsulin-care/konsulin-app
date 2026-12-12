import { renderWithQuery } from '@/__tests__/react-test-utils';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSearchParams } from 'next/navigation';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ResearchForm from '../research-form';

vi.mock('@/i18n', async () =>
  (await import('@/__tests__/mocks/i18n-mock')).i18nMockFactory()
);
vi.mock('@/context/auth/authContext', async () => ({
  ...(await import('@/__tests__/mocks/research-form')).researcherAuthMock
}));

vi.mock('@/services/api', () => ({
  getAPI: () =>
    Promise.resolve({
      get: vi.fn().mockResolvedValue({
        data: {
          entry: [
            { resource: { id: 'phq9', title: 'PHQ-9', status: 'active' } },
            { resource: { id: 'gad7', title: 'GAD-7', status: 'active' } },
            { resource: { id: 'who5', title: 'WHO-5', status: 'active' } }
          ]
        }
      }),
      post: vi.fn().mockResolvedValue({ data: { id: 'new-id' } })
    })
}));

vi.mock('next/navigation', async () => ({
  ...(await import('@/__tests__/mocks/research-form')).researchRouterMock,
  usePathname: () => '/research/register',
  useSearchParams: vi.fn()
}));

const VALID_FORM_DATA = {
  title: 'Test Study',
  description: 'A test study',
  batches: [
    {
      startDate: '',
      endDate: '',
      questionnaireIds: [] as string[]
    }
  ]
};

describe('Questionnaire persistence - dual state bug', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('selectedIds derives from batches[].questionnaireIds on initial load', async () => {
    localStorage.setItem(
      'research-form-test-practitioner-id',
      JSON.stringify({
        ...VALID_FORM_DATA,
        batches: [
          { ...VALID_FORM_DATA.batches[0], questionnaireIds: ['phq9', 'gad7'] }
        ],
        page: 'questionnaire'
      })
    );

    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams('page=questionnaire') as unknown as ReturnType<
        typeof useSearchParams
      >
    );

    renderWithQuery(<ResearchForm />);

    await waitFor(() => {
      expect(screen.getAllByText('PHQ-9').length).toBeGreaterThanOrEqual(1);
    });

    expect(screen.getByText('Selected (2)')).toBeInTheDocument();
    // The live preview in the title/questionnaire aside lists the same titles.
    expect(screen.getAllByText('PHQ-9').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('GAD-7').length).toBeGreaterThanOrEqual(1);
  });

  it('selections persist across component remount (navigation simulation)', async () => {
    localStorage.setItem(
      'research-form-test-practitioner-id',
      JSON.stringify({
        ...VALID_FORM_DATA,
        batches: [
          { ...VALID_FORM_DATA.batches[0], questionnaireIds: ['phq9'] }
        ],
        page: 'questionnaire'
      })
    );

    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams('page=questionnaire') as unknown as ReturnType<
        typeof useSearchParams
      >
    );

    const { unmount } = renderWithQuery(<ResearchForm />);

    await waitFor(() => {
      expect(screen.getAllByText('PHQ-9').length).toBeGreaterThanOrEqual(1);
    });

    expect(screen.getByText('Selected (1)')).toBeInTheDocument();

    unmount();

    renderWithQuery(<ResearchForm />);

    await waitFor(() => {
      expect(screen.getAllByText('PHQ-9').length).toBeGreaterThanOrEqual(1);
    });

    expect(screen.getByText('Selected (1)')).toBeInTheDocument();
  });

  it('clicking items updates selection immediately (multi-select append)', async () => {
    const user = userEvent.setup();

    localStorage.setItem(
      'research-form-test-practitioner-id',
      JSON.stringify({
        ...VALID_FORM_DATA,
        title: 'Test Study',
        batches: [{ ...VALID_FORM_DATA.batches[0], questionnaireIds: [] }],
        page: 'questionnaire'
      })
    );

    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams('page=questionnaire') as unknown as ReturnType<
        typeof useSearchParams
      >
    );

    renderWithQuery(<ResearchForm />);

    await waitFor(() => {
      expect(
        screen.getByText('Upload Custom Questionnaire')
      ).toBeInTheDocument();
    });

    const trigger = screen.getByRole('combobox');
    await user.click(trigger);

    await waitFor(() => {
      expect(screen.getByText('PHQ-9')).toBeInTheDocument();
    });
    const phq9Item = screen.getAllByText('PHQ-9').at(-1) as HTMLElement;
    await user.click(phq9Item);

    await waitFor(() => {
      expect(screen.getByText('Selected (1)')).toBeInTheDocument();
    });
  });

  it('dedupes the pool when two batches hold the same questionnaires', async () => {
    localStorage.setItem(
      'research-form-test-practitioner-id',
      JSON.stringify({
        ...VALID_FORM_DATA,
        batches: [
          { ...VALID_FORM_DATA.batches[0], questionnaireIds: ['phq9', 'gad7'] },
          { ...VALID_FORM_DATA.batches[0], questionnaireIds: ['phq9', 'gad7'] }
        ],
        page: 'questionnaire'
      })
    );

    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams('page=questionnaire') as unknown as ReturnType<
        typeof useSearchParams
      >
    );

    renderWithQuery(<ResearchForm />);

    await waitFor(() => {
      expect(screen.getAllByText('PHQ-9').length).toBeGreaterThanOrEqual(1);
    });

    expect(screen.getByText('Selected (2)')).toBeInTheDocument();
  });

  it('keeps a per-batch removal when a questionnaire is added in step 2', async () => {
    const user = userEvent.setup();

    localStorage.setItem(
      'research-form-test-practitioner-id',
      JSON.stringify({
        ...VALID_FORM_DATA,
        batches: [
          { ...VALID_FORM_DATA.batches[0], questionnaireIds: ['phq9', 'gad7'] },
          { ...VALID_FORM_DATA.batches[0], questionnaireIds: ['gad7'] }
        ],
        page: 'questionnaire'
      })
    );

    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams('page=questionnaire') as unknown as ReturnType<
        typeof useSearchParams
      >
    );

    renderWithQuery(<ResearchForm />);

    await waitFor(() => {
      expect(screen.getByText('Selected (2)')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('combobox'));
    await waitFor(() => {
      expect(screen.getByText('WHO-5')).toBeInTheDocument();
    });
    await user.click(screen.getAllByText('WHO-5').at(-1) as HTMLElement);

    await waitFor(
      () => {
        const draft = JSON.parse(
          localStorage.getItem('research-form-test-practitioner-id') ?? '{}'
        ) as { batches?: Array<{ questionnaireIds: string[] }> };
        expect(draft.batches?.[0]?.questionnaireIds).toEqual([
          'phq9',
          'gad7',
          'who5'
        ]);
        expect(draft.batches?.[1]?.questionnaireIds).toEqual(['gad7', 'who5']);
      },
      { timeout: 3000 }
    );
  });
});
