import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AssessmentsList from '../assessments-list';

const { mockUseCuratedAssessments, mockUseFeaturedAssessments } = vi.hoisted(
  () => ({
    mockUseCuratedAssessments: vi.fn(),
    mockUseFeaturedAssessments: vi.fn()
  })
);

vi.mock('@/services/api/assessment', () => ({
  useCuratedAssessments: mockUseCuratedAssessments,
  useFeaturedAssessments: mockUseFeaturedAssessments
}));

vi.mock('@/services/api/research', () => ({
  useResearchProgress: vi.fn(() => ({ data: undefined, isLoading: false }))
}));

vi.mock('@/i18n', () => ({
  useTranslations: vi.fn(
    () => (key: string, params?: Record<string, string | number>) => {
      if (key === 'subtitle_assessments') {
        const count = Number(params?.count ?? 0);
        return count === 1 ? '1 assessment' : `${count} assessments`;
      }
      const translations: Record<string, string> = {
        pill_self_checkup: 'Self Checkup',
        search: 'Search Assessment',
        clear_all: 'Clear all',
        results_n: 'Results ({n})',
        all_instruments_n: 'All Instruments ({n})',
        no_instruments: 'No instruments found',
        no_instruments_filter: 'No instruments match the selected filters.',
        try_different: 'Try a different search term or clear filters.',
        loading: 'Loading...',
        editors_picks: "Editor's Picks",
        filter: 'Filter',
        apply: 'Apply',
        category: 'Category',
        sort: 'Sort',
        'category.physical-health': 'Physical Health',
        'category.mental-emotional-health': 'Mental & Emotional Health',
        'category.social-health-relationships': 'Social Health & Relationships',
        'category.functional-capacity': 'Functional Capacity',
        'category.meaning-purpose-fulfilment': 'Meaning, Purpose & Fulfilment',
        'category.health-behaviours-lifestyle': 'Health Behaviours & Lifestyle',
        'category.environmental-contextual': 'Environmental & Contextual'
      };
      return translations[key] ?? key;
    }
  )
}));

vi.mock('@/context/auth/authContext', () => ({
  useAuth: vi.fn(() => ({
    state: { userInfo: { role_name: 'patient' } },
    isLoading: false
  }))
}));

vi.mock('next/navigation', () => ({
  useRouter: vi.fn(() => ({ push: vi.fn() })),
  useSearchParams: vi.fn(() => new URLSearchParams()),
  usePathname: vi.fn(() => '/assessments')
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

vi.mock('@/components/research-quote', () => ({
  ResearchQuote: ({ className }: { className?: string }) => (
    <p data-testid='research-quote' className={className}>
      Research quote
    </p>
  )
}));

vi.mock('@/components/ui/input-with-icon', () => ({
  InputWithIcon: ({
    value,
    onChange,
    placeholder
  }: {
    value: string;
    onChange: (e: { target: { value: string } }) => void;
    placeholder: string;
  }) => (
    <input
      data-testid='search-input'
      value={value}
      onChange={onChange}
      placeholder={placeholder}
    />
  )
}));

vi.mock('@/lib/lazy-component', () => ({
  lazyComponent: () => () => <div data-testid='drawer-content' />
}));

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  });
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
}

const wrapper = createWrapper();

const MOCK_CURATED = [
  {
    resourceType: 'Questionnaire' as const,
    id: 'phq-9',
    title: 'PHQ-9',
    description: 'Depression screening',
    status: 'active' as const,
    extension: [],
    useContext: [],
    code: []
  },
  {
    resourceType: 'Questionnaire' as const,
    id: 'gad-7',
    title: 'GAD-7',
    description: 'Anxiety screening',
    status: 'active' as const,
    extension: [],
    useContext: [],
    code: []
  }
];

/** Featured item with a distinct ID so it doesn't duplicate grid items. */
const MOCK_FEATURED = [
  {
    resourceType: 'Questionnaire' as const,
    id: 'who-5',
    title: 'WHO-5',
    description: 'Well-being index',
    status: 'active' as const,
    extension: [],
    useContext: [],
    code: []
  }
];

afterEach(() => {
  vi.clearAllMocks();
});

describe('AssessmentsList', () => {
  function renderPage() {
    return render(<AssessmentsList />, { wrapper });
  }

  it('renders the title as a PageHeading h1 and keeps the filtered count subtitle on AppBar', () => {
    mockUseCuratedAssessments.mockReturnValue({
      data: MOCK_CURATED,
      isLoading: false
    });
    mockUseFeaturedAssessments.mockReturnValue({
      data: MOCK_FEATURED,
      isLoading: false
    });
    renderPage();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Self Checkup' })
    ).toBeInTheDocument();
    const appBar = screen.getByTestId('app-bar');
    expect(appBar).not.toHaveAttribute('data-title');
    expect(appBar).toHaveAttribute('data-subtitle', '2 assessments');
  });

  it('renders inside a wide page layout', () => {
    mockUseCuratedAssessments.mockReturnValue({
      data: MOCK_CURATED,
      isLoading: false
    });
    mockUseFeaturedAssessments.mockReturnValue({
      data: MOCK_FEATURED,
      isLoading: false
    });
    const { container } = renderPage();
    expect(container.querySelector('[data-layout="wide"]')).toBeInTheDocument();
  });

  it('uses a responsive instruments grid with a 2xl fourth column', () => {
    mockUseCuratedAssessments.mockReturnValue({
      data: MOCK_CURATED,
      isLoading: false
    });
    mockUseFeaturedAssessments.mockReturnValue({
      data: MOCK_FEATURED,
      isLoading: false
    });
    renderPage();
    const grid = screen.getByText('PHQ-9').closest('.grid');
    expect(grid).not.toBeNull();
    expect(grid?.className).toContain('md:grid-cols-2');
    expect(grid?.className).toContain('lg:grid-cols-3');
    expect(grid?.className).toContain('2xl:grid-cols-4');
  });

  it('renders the shared research-quote lead line below its PageHeading', () => {
    mockUseCuratedAssessments.mockReturnValue({
      data: MOCK_CURATED,
      isLoading: false
    });
    mockUseFeaturedAssessments.mockReturnValue({
      data: MOCK_FEATURED,
      isLoading: false
    });
    renderPage();
    const heading = screen.getByRole('heading', {
      level: 1,
      name: 'Self Checkup'
    });
    const quote = screen.getByTestId('research-quote');
    expect(quote.className).toContain('px-4');
    expect(
      heading.compareDocumentPosition(quote) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('styles the instruments results label with text-card-title-sm neither text-sm nor font-bold', () => {
    mockUseCuratedAssessments.mockReturnValue({
      data: MOCK_CURATED,
      isLoading: false
    });
    mockUseFeaturedAssessments.mockReturnValue({
      data: MOCK_FEATURED,
      isLoading: false
    });
    renderPage();
    const results = screen.getByRole('heading', {
      level: 2,
      name: 'All Instruments (2)'
    });
    expect(results.className).toContain('text-card-title-sm');
    expect(results.className).toContain('text-charcoal-700');
    expect(results.className).toContain('mb-2');
    expect(results.className).not.toContain('text-sm');
    expect(results.className).not.toContain('font-bold');
  });

  it('renders the all instruments count', () => {
    mockUseCuratedAssessments.mockReturnValue({
      data: MOCK_CURATED,
      isLoading: false
    });
    mockUseFeaturedAssessments.mockReturnValue({
      data: MOCK_FEATURED,
      isLoading: false
    });
    renderPage();
    expect(screen.getByText('All Instruments (2)')).toBeInTheDocument();
  });

  it('renders search input', () => {
    mockUseCuratedAssessments.mockReturnValue({
      data: MOCK_CURATED,
      isLoading: false
    });
    mockUseFeaturedAssessments.mockReturnValue({
      data: MOCK_FEATURED,
      isLoading: false
    });
    renderPage();
    expect(
      screen.getByPlaceholderText('Search Assessment')
    ).toBeInTheDocument();
  });

  it('renders featured rail with Editor Picks header', () => {
    mockUseCuratedAssessments.mockReturnValue({
      data: MOCK_CURATED,
      isLoading: false
    });
    mockUseFeaturedAssessments.mockReturnValue({
      data: MOCK_FEATURED,
      isLoading: false
    });
    renderPage();
    expect(screen.getByText("Editor's Picks")).toBeInTheDocument();
  });

  it('hides featured rail when no featured items', () => {
    mockUseCuratedAssessments.mockReturnValue({
      data: MOCK_CURATED,
      isLoading: false
    });
    mockUseFeaturedAssessments.mockReturnValue({
      data: [],
      isLoading: false
    });
    renderPage();
    expect(screen.queryByText("Editor's Picks")).not.toBeInTheDocument();
  });

  it('renders all instruments in a grid', () => {
    mockUseCuratedAssessments.mockReturnValue({
      data: MOCK_CURATED,
      isLoading: false
    });
    mockUseFeaturedAssessments.mockReturnValue({
      data: MOCK_FEATURED,
      isLoading: false
    });
    renderPage();
    expect(screen.getByText('PHQ-9')).toBeInTheDocument();
    expect(screen.getByText('GAD-7')).toBeInTheDocument();
  });

  it('filters instruments by search term', async () => {
    mockUseCuratedAssessments.mockReturnValue({
      data: MOCK_CURATED,
      isLoading: false
    });
    mockUseFeaturedAssessments.mockReturnValue({
      data: MOCK_FEATURED,
      isLoading: false
    });
    renderPage();
    const input = screen.getByTestId('search-input');
    fireEvent.change(input, { target: { value: 'depression' } });

    await waitFor(() => {
      expect(screen.getByText('PHQ-9')).toBeInTheDocument();
      expect(screen.queryByText('GAD-7')).not.toBeInTheDocument();
    });
  });

  it('shows empty state when no results match', async () => {
    mockUseCuratedAssessments.mockReturnValue({
      data: MOCK_CURATED,
      isLoading: false
    });
    mockUseFeaturedAssessments.mockReturnValue({
      data: MOCK_FEATURED,
      isLoading: false
    });
    renderPage();
    const input = screen.getByTestId('search-input');
    fireEvent.change(input, { target: { value: 'zzzznonexistent' } });

    await waitFor(() => {
      expect(screen.getByText('No instruments found')).toBeInTheDocument();
    });
  });

  it('shows loading state while fetching', () => {
    mockUseCuratedAssessments.mockReturnValue({
      data: [],
      isLoading: true
    });
    mockUseFeaturedAssessments.mockReturnValue({
      data: [],
      isLoading: true
    });

    renderPage();
    expect(screen.getByText('Loading...')).toBeInTheDocument();
  });

  it('renders at least one button (filter trigger)', () => {
    mockUseCuratedAssessments.mockReturnValue({
      data: MOCK_CURATED,
      isLoading: false
    });
    mockUseFeaturedAssessments.mockReturnValue({
      data: MOCK_FEATURED,
      isLoading: false
    });
    renderPage();
    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBeGreaterThan(0);
  });

  it('renders the search badge with accent colors', async () => {
    mockUseCuratedAssessments.mockReturnValue({
      data: MOCK_CURATED,
      isLoading: false
    });
    mockUseFeaturedAssessments.mockReturnValue({
      data: MOCK_FEATURED,
      isLoading: false
    });
    renderPage();
    const input = screen.getByTestId('search-input');
    fireEvent.change(input, { target: { value: 'depression' } });

    await waitFor(() => {
      const badge = screen.getByText('Search: depression');
      expect(badge.className).toContain('bg-accent');
      expect(badge.className).toContain('text-accent-foreground');
      expect(badge.className).toContain('w-fit');
      expect(badge.className).toContain('ring-1');
      expect(badge.className).toContain('ring-turquoise-deep');
      expect(badge.className).not.toContain('bg-secondary');
      expect(badge.className).not.toContain('text-white');
    });
  });

  it('renders the category badge with accent colors', async () => {
    mockUseCuratedAssessments.mockReturnValue({
      data: MOCK_CURATED,
      isLoading: false
    });
    mockUseFeaturedAssessments.mockReturnValue({
      data: MOCK_FEATURED,
      isLoading: false
    });
    renderPage();

    // Open the filter drawer and select a category
    fireEvent.click(screen.getAllByRole('button')[0]);
    const checkbox = await screen.findByLabelText('Physical Health');
    fireEvent.click(checkbox);
    fireEvent.click(screen.getByText('Apply'));

    await waitFor(() => {
      const badge = screen.getByText('physical-health');
      expect(badge.className).toContain('bg-accent');
      expect(badge.className).toContain('text-accent-foreground');
      expect(badge.className).toContain('w-fit');
      expect(badge.className).toContain('ring-1');
      expect(badge.className).toContain('ring-turquoise-deep');
      expect(badge.className).not.toContain('bg-secondary');
      expect(badge.className).not.toContain('text-white');
    });
  });
});
