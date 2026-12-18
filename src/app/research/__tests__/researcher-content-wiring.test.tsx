import { wrapper } from '@/__tests__/react-test-utils';
import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ResearcherContent from '../researcher-content';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('@/services/api/researcher', () => ({
  useResearcherDashboard: () => ({
    data: { studies: [], totalParticipants: 12 },
    isLoading: false
  })
}));

vi.mock('@/services/api/research-counts', () => ({
  useStudyCardCounts: () => ({
    responses: 0,
    completions: 0,
    participants: 12,
    isPending: false
  }),
  useBatchCounts: () => ({ responses: 0, completions: 0 }),
  useStudyParticipantCount: () => ({ data: 12 }),
  useResponseTrend: () => ({ thisWeek: 0, lastWeek: 0 })
}));

vi.mock('@/services/api/research-findings', () => {
  class StudyConflictError extends Error {}
  return {
    StudyConflictError,
    usePostFinding: () => ({
      mutate: vi.fn(),
      isPending: false,
      isSuccess: false,
      error: null
    })
  };
});

/**
 * Builds a researcher study with one far-future batch.
 *
 * @param id - Study id.
 * @param title - Study title.
 * @returns The researcher study fixture.
 */
function makeStudy(id: string, title: string): ResearchStudyWithBatches {
  const batch = {
    id: `${id}-batch`,
    start: '2099-01-01',
    end: '2099-12-31',
    questionnaireIds: ['phq2']
  };
  return {
    study: {
      resourceType: 'ResearchStudy',
      id,
      status: 'active',
      title
    },
    batches: [batch],
    currentBatch: batch,
    daysRemaining: 100
  };
}

/**
 * Builds a researcher study with a single batch spanning the given period.
 *
 * @param id - Study id.
 * @param title - Study title.
 * @param start - Batch start, yyyy-mm-dd.
 * @param end - Batch end, yyyy-mm-dd.
 * @returns The researcher study fixture.
 */
function makeDatedStudy(
  id: string,
  title: string,
  start: string,
  end: string
): ResearchStudyWithBatches {
  const batch = { id: `${id}-batch`, start, end, questionnaireIds: ['phq2'] };
  return {
    study: {
      resourceType: 'ResearchStudy',
      id,
      status: 'active',
      title
    },
    batches: [batch],
    currentBatch: null,
    daysRemaining: 0
  };
}

/**
 * Reads the study ids of the rendered study cards in document order.
 *
 * @returns Study ids from each card section id.
 */
function renderedStudyIds(): string[] {
  return screen
    .getAllByTestId('researcher-study-card')
    .map(card => (card.getAttribute('id') ?? '').replace('study-', ''));
}

describe('ResearcherContent', () => {
  it('renders the at-a-glance, studies and given-back sections in order', () => {
    render(
      <ResearcherContent
        isLoading={false}
        studies={[makeStudy('study-1', 'Sleep and Mood')]}
      />,
      { wrapper }
    );

    expect(screen.queryAllByRole('heading', { level: 1 })).toHaveLength(0);
    expect(screen.getByTestId('researcher-intro-title').tagName).toBe('H2');
    expect(screen.getByText('At a glance')).toBeInTheDocument();
    expect(screen.getByText('Your studies · 1')).toBeInTheDocument();
    expect(screen.getByText('What you have given back')).toBeInTheDocument();
    expect(screen.queryByTestId('researcher-next-step')).toBeNull();
    expect(screen.queryByTestId('next-step-card')).toBeNull();

    const sections = [
      screen.getByTestId('at-a-glance'),
      screen.getByTestId('researcher-studies'),
      screen.getByTestId('researcher-given-back')
    ];
    expect(
      sections[0].compareDocumentPosition(sections[1]) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      sections[1].compareDocumentPosition(sections[2]) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('shows the skeleton while loading', () => {
    render(<ResearcherContent isLoading studies={[]} />, { wrapper });

    expect(screen.getByTestId('research-skeleton')).toBeInTheDocument();
    expect(screen.queryByTestId('researcher-home')).toBeNull();
  });

  it('renders the get-started section and empty states without studies', () => {
    render(<ResearcherContent isLoading={false} studies={[]} />, { wrapper });

    expect(screen.getByText('Get started')).toBeInTheDocument();
    const register = screen.getByRole('link', { name: 'Register study' });
    expect(register).toHaveAttribute('href', '/research/register?page=title');
    expect(screen.queryByTestId('researcher-next-step')).toBeNull();
    expect(screen.queryByTestId('next-step-card')).toBeNull();
    expect(screen.queryByTestId('at-a-glance')).toBeNull();

    expect(
      screen.getByText('Register your first study to get started.')
    ).toBeInTheDocument();
    expect(screen.getByText('Nothing posted yet.')).toBeInTheDocument();
  });

  it('sorts study cards by status rank', () => {
    const upcoming = makeDatedStudy(
      'study-upcoming',
      'Upcoming Study',
      '2099-01-01',
      '2099-12-31'
    );
    const findingDue = makeDatedStudy(
      'study-due',
      'Finding Due Study',
      '2020-01-01',
      '2020-12-31'
    );
    const open = makeDatedStudy(
      'study-open',
      'Open Study',
      '2000-01-01',
      '2099-12-31'
    );

    render(
      <ResearcherContent
        isLoading={false}
        studies={[upcoming, findingDue, open]}
      />,
      { wrapper }
    );

    expect(renderedStudyIds()).toEqual([
      'study-due',
      'study-open',
      'study-upcoming'
    ]);
  });

  it('hides finished studies behind a toggle', () => {
    const open = makeDatedStudy(
      'study-open',
      'Open Study',
      '2000-01-01',
      '2099-12-31'
    );
    const finished = makeDatedStudy(
      'study-finished',
      'Finished Study',
      '2020-01-01',
      '2020-12-31'
    );
    finished.study.note = [
      {
        text: 'Batch finding.',
        time: '2021-02-01',
        extension: [
          {
            url: 'http://konsulin.care/fhir/StructureDefinition/findingBatch',
            valueReference: { reference: 'PlanDefinition/study-finished-batch' }
          }
        ]
      }
    ];

    render(<ResearcherContent isLoading={false} studies={[finished, open]} />, {
      wrapper
    });

    expect(renderedStudyIds()).toEqual(['study-open']);
    expect(screen.getByText('Your studies · 2')).toBeInTheDocument();

    const toggle = screen.getByRole('button', { name: 'Show finished (1)' });
    fireEvent.click(toggle);

    expect(renderedStudyIds()).toEqual(['study-open', 'study-finished']);
    expect(
      screen.getByRole('button', { name: 'Hide finished' })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hide finished' }));

    expect(renderedStudyIds()).toEqual(['study-open']);
  });

  it('renders no finding composer and only the given-back list in section 03', () => {
    const study = makeStudy('study-1', 'Sleep and Mood');
    study.study.note = [
      { text: 'Sleep improved for most participants.', time: '2026-01-01' }
    ];

    render(<ResearcherContent isLoading={false} studies={[study]} />, {
      wrapper
    });

    expect(screen.queryByTestId('finding-composer')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Post a finding' })).toBeNull();

    const givenBack = screen.getByTestId('researcher-given-back');
    expect(
      within(givenBack).getByTestId('given-back-list')
    ).toBeInTheDocument();
    expect(
      within(givenBack).getByText('Sleep improved for most participants.')
    ).toBeInTheDocument();
  });
});
