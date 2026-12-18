import { wrapper } from '@/__tests__/react-test-utils';
import type { ParticipantHomeData } from '@/app/research/home/use-participant-home';
import { cleanup, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ResearchContent from '../research-content';
import { makeStudyProgress, TITLE_MAP } from './research-fixtures';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

const homeState = vi.hoisted(() => ({ current: {} as unknown }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() })
}));

vi.mock('../home/use-participant-home', () => ({
  useParticipantHome: () => homeState.current
}));

vi.mock('@/services/api/research-counts', async importOriginal => {
  const actual =
    await importOriginal<typeof import('@/services/api/research-counts')>();
  return {
    ...actual,
    useStudyCardCounts: () => ({
      responses: 0,
      completions: 0,
      participants: 0,
      isPending: false
    }),
    useBatchCounts: () => ({ responses: 0, completions: 0 })
  };
});

const STUDY = makeStudyProgress();

/**
 * Builds the participant home data returned by the mocked hook.
 *
 * @param overrides - Home data overrides.
 * @returns The home data fixture.
 */
function makeHome(
  overrides: Partial<ParticipantHomeData> = {}
): ParticipantHomeData {
  const study = makeStudyProgress();
  return {
    scopedStudies: [study],
    joinedIds: [study.study.id ?? ''],
    catalogue: [study],
    shelves: { konsulin: [], others: [], total: 0 },
    queue: [
      {
        questionnaireId: 'phq2',
        studies: [study],
        leadStudy: study,
        closesOn: '2026-08-31'
      }
    ],
    totals: { questionnairesShared: 1, minutes: 8, studies: 1 },
    statuses: new Map([['research', { status: 'needs-you' }]]),
    findings: [],
    guestBanner: null,
    titleMap: TITLE_MAP,
    isLoading: false,
    titlesPending: false,
    isError: false,
    isGuest: false,
    konsulinOrganizationId: '',
    today: '2026-08-15',
    ...overrides
  };
}

/**
 * Builds participant home data for a visitor who has joined no study.
 *
 * @param overrides - Home data overrides.
 * @returns The zero-study home data fixture.
 */
function makeFirstRunHome(
  overrides: Partial<ParticipantHomeData> = {}
): ParticipantHomeData {
  return makeHome({
    joinedIds: [],
    scopedStudies: [],
    queue: [],
    statuses: new Map(),
    totals: { questionnairesShared: 0, minutes: 0, studies: 0 },
    findings: [],
    ...overrides
  });
}

/** One unlocked finding used by the first-run learning case. */
const FINDING = {
  studyId: 'research',
  studyTitle: 'Konsulin Mental Health Survey',
  text: 'Half of the participants slept better.',
  time: '2026-08-01T00:00:00.000Z',
  locked: true
};

/**
 * Renders the participant content with the given home data.
 *
 * @param home - Home data fixture.
 * @param onStart - Start callback.
 * @returns The render result.
 */
function renderParticipant(
  home: ParticipantHomeData,
  onStart = vi.fn()
): ReturnType<typeof render> {
  homeState.current = home;
  return render(
    <ResearchContent
      isResearcher={false}
      researcherLoading={false}
      researcherStudies={[]}
      isLoading={false}
      activeStudyId=''
      onStart={onStart}
      onSlideChange={vi.fn()}
      onResearcherStudyClick={vi.fn()}
    />,
    { wrapper }
  );
}

beforeEach(() => {
  homeState.current = makeHome();
});

describe('ResearchContent participant home', () => {
  it('renders no h1, a paragraph intro title and the section headings in order', () => {
    renderParticipant(makeHome());

    expect(screen.queryAllByRole('heading', { level: 1 })).toHaveLength(0);
    expect(screen.getByTestId('home-intro-title').tagName).toBe('P');
    const headers = screen.getAllByTestId(/section-header-/);
    expect(headers.map(header => header.getAttribute('data-testid'))).toEqual([
      'section-header-1',
      'section-header-2',
      'section-header-3',
      'section-header-4',
      'section-header-5'
    ]);
  });

  it('renders Your studies only when the participant has joined a study', () => {
    renderParticipant(makeHome());
    expect(screen.getByTestId('your-studies')).toBeInTheDocument();

    cleanup();
    renderParticipant(
      makeHome({
        scopedStudies: [],
        joinedIds: [],
        queue: [],
        statuses: new Map()
      })
    );

    expect(screen.queryByTestId('your-studies')).toBeNull();
    expect(screen.getByTestId('section-header-2')).toHaveTextContent(
      'Why trust Konsulin'
    );
    expect(screen.getByTestId('section-header-2')).not.toHaveTextContent(
      'Your studies'
    );
  });

  it('renders the up-next lead card without a start button', () => {
    renderParticipant(makeHome());

    const lead = screen.getByTestId('up-next-lead');
    expect(lead).toBeInTheDocument();
    expect(within(lead).queryByRole('button')).toBeNull();
  });

  it('renders no carousel element', () => {
    renderParticipant(makeHome());

    expect(screen.queryByTestId('research-carousel')).toBeNull();
    expect(screen.queryAllByTestId(/research-slide-/)).toHaveLength(0);
  });
});

describe('ResearchContent first-run home', () => {
  it('shows the first-run card instead of the up-next, your-studies and given blocks', () => {
    renderParticipant(makeFirstRunHome());

    expect(screen.getByTestId('home-first-run')).toBeInTheDocument();
    expect(screen.queryByTestId('up-next-block')).toBeNull();
    expect(screen.queryByTestId('your-studies')).toBeNull();
    expect(screen.queryByTestId('given-panel')).toBeNull();
  });

  it('numbers open to join first and trust second without findings', () => {
    renderParticipant(makeFirstRunHome());

    const headers = screen.getAllByTestId(/section-header-/);
    expect(headers.map(header => header.getAttribute('data-testid'))).toEqual([
      'section-header-1',
      'section-header-2'
    ]);
    expect(screen.getByTestId('section-header-1')).toHaveTextContent(
      'Open to join'
    );
    expect(screen.getByTestId('section-header-2')).toHaveTextContent(
      'Why trust Konsulin'
    );
    expect(screen.queryByTestId('findings-empty')).toBeNull();
  });

  it('renders open-to-join first, trust second and learning third for locked findings', () => {
    renderParticipant(makeFirstRunHome({ findings: [FINDING] }));

    const headers = screen.getAllByTestId(/section-header-/);
    expect(headers.map(header => header.getAttribute('data-testid'))).toEqual([
      'section-header-1',
      'section-header-2',
      'section-header-3'
    ]);
    expect(screen.getByTestId('open-to-join-block')).toBeInTheDocument();
    expect(screen.getByTestId('learning-block')).toBeInTheDocument();
    expect(screen.getByTestId('section-header-1')).toHaveTextContent(
      'Open to join'
    );
    expect(screen.getByTestId('section-header-2')).toHaveTextContent(
      'Why trust Konsulin'
    );
    expect(screen.getByTestId('section-header-3')).toHaveTextContent(
      'What we are learning'
    );
  });

  it('renders the trust section immediately before the learning section', () => {
    renderParticipant(makeHome());
    expect(screen.getByTestId('trust-strip').nextElementSibling).toBe(
      screen.getByTestId('learning-block')
    );

    cleanup();
    renderParticipant(makeFirstRunHome({ findings: [FINDING] }));
    expect(screen.getByTestId('trust-strip').nextElementSibling).toBe(
      screen.getByTestId('learning-block')
    );
  });

  it('renders the learning heading and its plain-language subtitle', () => {
    renderParticipant(makeFirstRunHome({ findings: [FINDING] }));

    expect(screen.getByTestId('section-header-3')).toHaveTextContent(
      'What we are learning'
    );
    expect(screen.getByTestId('learning-subtitle')).toHaveTextContent(
      'Plain-language updates from the research team, based on people who took part.'
    );
  });
});

describe('ResearchContent researcher branch', () => {
  it('renders the researcher content instead of the participant home', () => {
    homeState.current = makeHome();
    const study = STUDY;
    render(
      <ResearchContent
        isResearcher
        researcherLoading={false}
        researcherStudies={[]}
        isLoading={false}
        activeStudyId={study.study.id ?? ''}
        practitionerId='practitioner-1'
        onStart={vi.fn()}
        onSlideChange={vi.fn()}
        onResearcherStudyClick={vi.fn()}
      />
    );

    expect(screen.queryByTestId('participant-home')).toBeNull();
  });
});
