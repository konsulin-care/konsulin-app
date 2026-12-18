import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/i18n', () => ({
  useTranslations: vi.fn(
    (namespace?: string) =>
      (key: string, params?: Record<string, string | number>) => {
        if (namespace === 'page-header') {
          if (key === 'subtitle_questions') {
            return `${Number(params?.count ?? 0)} questions`;
          }
          const pageHeader: Record<string, string> = {
            pill_self_checkup: 'Self Checkup'
          };
          return pageHeader[key] ?? key;
        }
        if (key === 'about.minutes') {
          return `About ${Number(params?.minutes ?? 0)} min`;
        }
        return key;
      }
  )
}));

vi.mock('@/context/auth/authContext', () => ({
  useAuth: vi.fn()
}));

vi.mock('@/services/api/assessment', () => ({
  useQuestionnaire: vi.fn()
}));

vi.mock('@/hooks/useTodaySessions', () => ({
  useTodaySessions: vi.fn()
}));

vi.mock('next/navigation', () => ({
  useSearchParams: vi.fn(() => new URLSearchParams('id=phq-9'))
}));

vi.mock('@/components/app-bar', async () => {
  const { useNavTitle } = await import('@/components/app-bar/nav-title');
  return {
    AppBar: ({
      title,
      subtitle,
      parents
    }: {
      title?: string;
      subtitle?: string;
      parents?: unknown[];
    }) => (
      <header
        data-testid='app-bar'
        data-title={title}
        data-subtitle={subtitle ?? ''}
        data-parents={JSON.stringify(parents ?? [])}
      />
    ),
    PageHeading: ({ children }: { children: React.ReactNode }) => (
      <h1>{children}</h1>
    ),
    useNavTitle
  };
});

vi.mock('@/components/general/fhir-forms-renderer', () => ({
  __esModule: true,
  default: () => <div data-testid='fhir-forms-renderer'>Form</div>
}));

import { useAuth } from '@/context/auth/authContext';
import { useTodaySessions } from '@/hooks/useTodaySessions';
import { useQuestionnaire } from '@/services/api/assessment';
import AssessmentsDetail, {
  resolveDetailPageTitle
} from '../assessments-detail';

const QUESTIONNAIRE_RESOURCE = {
  resourceType: 'Questionnaire',
  id: 'phq-9',
  title: 'PHQ-9',
  status: 'active',
  item: [
    { linkId: 'instruksi', type: 'display' },
    {
      linkId: 'grp',
      type: 'group',
      item: [{ linkId: 'q1', type: 'choice' }]
    },
    { linkId: 'q2', type: 'choice' }
  ]
} as const;

const DURATION_EXTENSION_URL =
  'http://konsulin.care/fhir/StructureDefinition/questionnaireEstimatedDuration';

describe('resolveDetailPageTitle', () => {
  it('returns the questionnaire title verbatim when present', () => {
    expect(
      resolveDetailPageTitle([{ resource: { title: 'PHQ-9' } }], 'phq-9')
    ).toBe('PHQ-9');
  });

  it('falls back to the all-caps questionnaire id when the title is missing', () => {
    expect(resolveDetailPageTitle([{ resource: {} }], 'gad-7')).toBe('GAD 7');
    expect(resolveDetailPageTitle(null, 'ocean')).toBe('OCEAN');
  });
});

describe('AssessmentsDetail layout', () => {
  beforeEach(() => {
    vi.mocked(useAuth).mockReturnValue({
      isLoading: false,
      state: {
        isAuthenticated: false,
        userInfo: {
          role_name: 'Guest',
          fhirId: 'guest-1',
          fullname: 'Guest',
          email: 'guest@example.com'
        }
      },
      dispatch: vi.fn()
    } as unknown as ReturnType<typeof useAuth>);
    vi.mocked(useQuestionnaire).mockReturnValue({
      data: [{ resource: QUESTIONNAIRE_RESOURCE }],
      isLoading: false
    } as unknown as ReturnType<typeof useQuestionnaire>);
    vi.mocked(useTodaySessions).mockReturnValue({
      data: [],
      isLoading: false
    });
  });

  it('renders inside the wide layout with the form column and the about panel beside it', async () => {
    const { container } = render(<AssessmentsDetail />);

    const panel = await screen.findByTestId('assessment-about-panel');
    const layout = container.querySelector('[data-layout="wide"]');
    const formColumn = screen.getByTestId('assessment-form-column');

    expect(layout).toContainElement(formColumn);
    expect(formColumn).toHaveClass('lg:col-span-2');
    expect(formColumn).not.toContainElement(panel);
    expect(panel.parentElement).toHaveClass('lg:grid-cols-3');
  });

  it('shows the form once the questionnaire is loaded', async () => {
    render(<AssessmentsDetail />);

    await waitFor(() =>
      expect(screen.getByTestId('fhir-forms-renderer')).toBeInTheDocument()
    );
  });

  it('renders title as a PageHeading h1 with question-count subtitle and assessments parent', async () => {
    render(<AssessmentsDetail />);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'PHQ-9' })
    ).toBeInTheDocument();
    const appBar = screen.getByTestId('app-bar');
    expect(appBar).not.toHaveAttribute('data-title');
    expect(appBar).toHaveAttribute('data-subtitle', '2 questions');
    expect(JSON.parse(appBar.getAttribute('data-parents') ?? '[]')).toEqual([
      { label: 'Self Checkup', href: '/assessments' }
    ]);
  });

  it('appends the estimated duration when the questionnaire carries one', async () => {
    vi.mocked(useQuestionnaire).mockReturnValue({
      data: [
        {
          resource: {
            ...QUESTIONNAIRE_RESOURCE,
            extension: [
              {
                url: DURATION_EXTENSION_URL,
                valueDuration: { value: 2 }
              }
            ]
          }
        }
      ],
      isLoading: false
    } as unknown as ReturnType<typeof useQuestionnaire>);

    render(<AssessmentsDetail />);

    const appBar = await screen.findByTestId('app-bar');
    expect(appBar).toHaveAttribute(
      'data-subtitle',
      '2 questions · About 2 min'
    );
  });
});
