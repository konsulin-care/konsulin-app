import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { rendererInstances } = vi.hoisted(() => ({
  rendererInstances: [] as string[]
}));

vi.mock('@/i18n', () => ({
  useTranslations: vi.fn(
    (namespace?: string) =>
      (key: string, params?: Record<string, string | number>) => {
        if (namespace === 'page-header') {
          if (key === 'subtitle_questions') {
            const count = Number(params?.count ?? 0);
            return count === 1 ? '1 question' : `${count} questions`;
          }
          const pageHeader: Record<string, string> = {
            pill_self_checkup: 'Self Checkup',
            assessment_center: 'Assessment Center'
          };
          return pageHeader[key] ?? key;
        }
        const translations: Record<string, string> = {
          not_found: 'Questionnaire not found',
          select_patient: 'Select patient',
          'about.minutes': `About ${Number(params?.minutes ?? 0)} min`
        };
        return translations[key] ?? key;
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
  useSearchParams: vi.fn(),
  useRouter: vi.fn()
}));

vi.mock('@/components/general/content-wraper', () => ({
  __esModule: true,
  default: ({
    children,
    className
  }: {
    children: React.ReactNode;
    className?: string;
  }) => (
    <div data-testid='content-wraper' className={className}>
      {children}
    </div>
  )
}));

vi.mock('@/components/general/empty-state', () => ({
  __esModule: true,
  default: ({
    title,
    subtitle,
    className
  }: {
    title?: string;
    subtitle?: string;
    className?: string;
  }) => (
    <div data-testid='empty-state' className={className}>
      <div data-testid='empty-state-title'>{title}</div>
      <div data-testid='empty-state-subtitle'>{subtitle}</div>
    </div>
  )
}));

vi.mock('@/components/icons', () => ({
  LoadingSpinnerIcon: ({ className }: { className?: string }) => (
    <div data-testid='loading-spinner' className={className}>
      Loading...
    </div>
  )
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

vi.mock('@/components/general/fhir-forms-renderer', async () => {
  const React = await import('react');
  return {
    __esModule: true,
    default: (props: { patientId?: string }) => {
      React.useEffect(() => {
        rendererInstances.push(`instance-${rendererInstances.length}`);
      }, []);
      return (
        <div
          data-testid='fhir-forms-renderer'
          data-patient-id={props.patientId}
        >
          Form Renderer
        </div>
      );
    }
  };
});

vi.mock('@/app/assessments/soap/participant', () => ({
  __esModule: true,
  default: () => <div data-testid='participant-selector'>Select patient</div>
}));

vi.mock('@/lib/lazy-component', async () => {
  const mod = await vi.importActual<typeof import('@/lib/lazy-component')>(
    '@/lib/lazy-component'
  );
  const React = await import('react');
  const lazyComponent = (
    loader: () => Promise<{ default: React.ComponentType }>
  ) => {
    const LazyComp = React.lazy(loader);
    // eslint-disable-next-line react/display-name
    return (props: Record<string, unknown>) =>
      React.createElement(
        React.Suspense,
        {
          fallback: React.createElement('div', {
            'data-testid': 'lazy-loading'
          })
        },
        React.createElement(LazyComp, props)
      );
  };
  return { ...mod, lazyComponent };
});

import { useAuth } from '@/context/auth/authContext';
import { useTodaySessions } from '@/hooks/useTodaySessions';
import { useQuestionnaire } from '@/services/api/assessment';
import { useSearchParams } from 'next/navigation';
import AssessmentsDetail from '../app/assessments/assessments-detail';

describe('AssessmentsDetail', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } }
    });
    vi.clearAllMocks();
    rendererInstances.length = 0;

    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams('id=q-123') as unknown as ReturnType<
        typeof useSearchParams
      >
    );

    vi.mocked(useAuth).mockReturnValue({
      isLoading: false,
      state: {
        isAuthenticated: false,
        userInfo: {
          role_name: 'Patient',
          fhirId: 'patient-1',
          fullname: 'John Doe',
          email: 'john@example.com'
        }
      },
      dispatch: vi.fn()
    });

    vi.mocked(useQuestionnaire).mockReturnValue({
      data: null,
      isLoading: false
    } as unknown as ReturnType<typeof useQuestionnaire>);

    vi.mocked(useTodaySessions).mockReturnValue({
      data: [],
      isLoading: false
    });
  });

  afterEach(() => {
    queryClient.clear();
  });

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  const waitForLoad = () =>
    waitFor(() => {
      expect(screen.queryByTestId('lazy-loading')).toBeNull();
    });

  it('renders loading spinner when questionnaire is loading', () => {
    vi.mocked(useQuestionnaire).mockReturnValue({
      data: null,
      isLoading: true
    } as unknown as ReturnType<typeof useQuestionnaire>);

    render(<AssessmentsDetail />, { wrapper });

    expect(screen.getByTestId('loading-spinner')).toBeDefined();
  });

  it('renders empty state when questionnaire is not found', async () => {
    render(<AssessmentsDetail />, { wrapper });

    await waitForLoad();

    expect(screen.getByTestId('empty-state-title')).toBeDefined();
    expect(screen.getByText('Questionnaire not found')).toBeDefined();
  });

  it('renders the title as a PageHeading h1 and keeps the question count subtitle on AppBar', async () => {
    vi.mocked(useQuestionnaire).mockReturnValue({
      data: [
        {
          resource: {
            id: 'q-123',
            resourceType: 'Questionnaire',
            title: 'Anxiety Test',
            item: [{ linkId: '1' }, { linkId: '2' }, { linkId: '3' }]
          }
        }
      ],
      isLoading: false
    } as unknown as ReturnType<typeof useQuestionnaire>);

    render(<AssessmentsDetail />, { wrapper });
    await waitForLoad();

    expect(
      screen.getByRole('heading', { level: 1, name: 'Anxiety Test' })
    ).toBeInTheDocument();
    const appBar = screen.getByTestId('app-bar');
    expect(appBar).not.toHaveAttribute('data-title');
    expect(appBar).toHaveAttribute('data-subtitle', '3 questions');
  });

  it('sets a single /assessments parent using the sidebar label', async () => {
    vi.mocked(useQuestionnaire).mockReturnValue({
      data: [
        {
          resource: {
            id: 'q-123',
            resourceType: 'Questionnaire',
            title: 'Anxiety Test'
          }
        }
      ],
      isLoading: false
    } as unknown as ReturnType<typeof useQuestionnaire>);

    render(<AssessmentsDetail />, { wrapper });
    await waitForLoad();

    expect(
      JSON.parse(
        screen.getByTestId('app-bar').getAttribute('data-parents') ?? '[]'
      )
    ).toEqual([{ label: 'Self Checkup', href: '/assessments' }]);
  });

  it('passes the auth fhirId as patientId for a Patient-role user', async () => {
    vi.mocked(useQuestionnaire).mockReturnValue({
      data: [
        {
          resource: {
            id: 'q-123',
            resourceType: 'Questionnaire',
            title: 'Anxiety Test'
          }
        }
      ],
      isLoading: false
    } as unknown as ReturnType<typeof useQuestionnaire>);

    render(<AssessmentsDetail />, { wrapper });
    await waitForLoad();

    expect(screen.getByTestId('fhir-forms-renderer')).toHaveAttribute(
      'data-patient-id',
      'patient-1'
    );
  });

  it('remounts FhirFormsRenderer when the id search param changes', async () => {
    vi.mocked(useQuestionnaire).mockReturnValue({
      data: [
        {
          resource: {
            id: 'q-123',
            resourceType: 'Questionnaire',
            title: 'Anxiety Test'
          }
        }
      ],
      isLoading: false
    } as unknown as ReturnType<typeof useQuestionnaire>);

    const { rerender } = render(<AssessmentsDetail />, { wrapper });
    await waitForLoad();
    expect(rendererInstances).toHaveLength(1);

    vi.mocked(useQuestionnaire).mockReturnValue({
      data: [
        {
          resource: {
            id: 'q-456',
            resourceType: 'Questionnaire',
            title: 'Depression Test'
          }
        }
      ],
      isLoading: false
    } as unknown as ReturnType<typeof useQuestionnaire>);
    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams('id=q-456') as unknown as ReturnType<
        typeof useSearchParams
      >
    );

    rerender(<AssessmentsDetail />);
    await waitForLoad();

    await waitFor(() => expect(rendererInstances).toHaveLength(2));
  });

  it('never uses a staff fhirId as patientId and offers the participant selector', async () => {
    vi.mocked(useAuth).mockReturnValue({
      isLoading: false,
      state: {
        isAuthenticated: true,
        userInfo: {
          role_name: 'Clinic Admin',
          fhirId: 'staff-1',
          fullname: 'Admin User',
          email: 'admin@example.com'
        }
      },
      dispatch: vi.fn()
    } as unknown as ReturnType<typeof useAuth>);
    vi.mocked(useQuestionnaire).mockReturnValue({
      data: [
        {
          resource: {
            id: 'q-123',
            resourceType: 'Questionnaire',
            title: 'Anxiety Test'
          }
        }
      ],
      isLoading: false
    } as unknown as ReturnType<typeof useQuestionnaire>);

    render(<AssessmentsDetail />, { wrapper });
    await waitForLoad();

    expect(screen.getByTestId('participant-selector')).toBeDefined();
    expect(screen.getByTestId('fhir-forms-renderer')).toHaveAttribute(
      'data-patient-id',
      ''
    );
  });
});
