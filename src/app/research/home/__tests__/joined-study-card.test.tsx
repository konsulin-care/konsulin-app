import type { ResearchBatch, StudyProgress } from '@/utils/fhir/research';
import { formatBatchDate } from '@/utils/format-batch-date';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import JoinedStudyCard, {
  type JoinedStudyCardProps
} from '../joined-study-card';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

const BATCHES: ResearchBatch[] = [
  {
    id: 'batch-1',
    start: '2026-06-01',
    end: '2026-06-30',
    questionnaireIds: ['phq2']
  },
  {
    id: 'batch-2',
    start: '2026-07-01',
    end: '2026-07-31',
    questionnaireIds: ['phq2', 'big-five-inventory']
  },
  {
    id: 'batch-3',
    start: '2026-08-01',
    end: '2026-08-31',
    questionnaireIds: ['phq2']
  }
];

/**
 * Builds a joined study progress fixture.
 *
 * @param overrides - Progress overrides.
 * @returns The study progress fixture.
 */
function makeProgress(overrides: Partial<StudyProgress> = {}): StudyProgress {
  return {
    study: {
      resourceType: 'ResearchStudy',
      id: 'research',
      status: 'active',
      title: 'Konsulin Mental Health Survey',
      sponsor: { display: 'Konsulin Research Lab' },
      principalInvestigator: { display: 'Dr. Ada' }
    },
    batches: BATCHES,
    currentBatch: BATCHES[1],
    completedCount: 1,
    totalCount: 2,
    isComplete: false,
    firstUncompletedQuestionnaireId: 'big-five-inventory',
    completedQuestionnaireIds: ['phq2'],
    history: [],
    ...overrides
  };
}

/**
 * Renders the joined study card with defaults for the option under test.
 *
 * @param overrides - Prop overrides.
 * @returns The render result.
 */
function renderCard(overrides: Partial<JoinedStudyCardProps> = {}) {
  return render(
    <JoinedStudyCard
      progress={makeProgress()}
      today='2026-07-15'
      {...overrides}
    />
  );
}

describe('JoinedStudyCard', () => {
  it('links the whole card title to the study', () => {
    renderCard();

    const link = screen.getByRole('link', {
      name: 'Konsulin Mental Health Survey'
    });
    expect(link).toHaveAttribute('href', '/study?id=research');
    expect(link).toHaveClass('after:absolute', 'after:inset-0');
    expect(screen.queryByRole('link', { name: 'Open study' })).toBeNull();
    expect(screen.queryByRole('button', { name: /see report/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /report/i })).toBeNull();
  });

  it('shows the kicker, one status chip and the batch segments', () => {
    renderCard();

    expect(
      screen.getByText('Konsulin Research Lab · led by Dr. Ada')
    ).toBeInTheDocument();
    expect(screen.getAllByTestId('joined-card-status')).toHaveLength(1);
    expect(screen.getByTestId('joined-card-status')).toHaveTextContent(
      'Needs you'
    );
    expect(screen.getByTestId('joined-card-status')).toHaveClass(
      'rounded-full',
      'w-fit'
    );
    expect(screen.getByTestId('batch-segments')).toBeInTheDocument();
  });

  it('shows the kind line and closing date in the meta line', () => {
    renderCard();

    expect(screen.getByTestId('joined-card-meta')).toHaveTextContent(
      `Batch 2 of 3 · closes ${formatBatchDate('2026-07-31', 'id')}`
    );
  });

  it('shows questionnaires done for a half-finished current batch', () => {
    renderCard();

    expect(screen.getByTestId('joined-card-progress')).toHaveTextContent(
      '1 of 2 questionnaires done'
    );
  });

  it('shows the shared row when the current batch is complete', () => {
    renderCard({
      progress: makeProgress({
        isComplete: true,
        completedCount: 2,
        completedQuestionnaireIds: ['phq2', 'big-five-inventory']
      })
    });

    expect(screen.getByTestId('joined-card-progress')).toHaveTextContent(
      'You shared this batch'
    );
    expect(screen.getByTestId('joined-card-status')).toHaveTextContent(
      'Shared this batch'
    );
  });

  it('shows the next batch opening date when no batch is open', () => {
    renderCard({
      progress: makeProgress({ currentBatch: null, completedCount: 0 })
    });

    expect(screen.getByTestId('joined-card-meta')).toHaveTextContent(
      `Batch 3 of 3 · opens ${formatBatchDate('2026-08-01', 'id')}`
    );
    expect(screen.queryByTestId('joined-card-progress')).toBeNull();
  });

  it('links the findings row to the learning section when the study has findings', () => {
    renderCard();
    expect(screen.queryByTestId('joined-card-findings')).toBeNull();

    renderCard({
      progress: makeProgress({
        study: {
          ...makeProgress().study,
          note: [
            { text: 'Sleep improved.', time: '2026-07-05T10:00:00Z' },
            { text: 'Mood held steady.', time: '2026-07-06T10:00:00Z' }
          ]
        }
      })
    });

    const link = screen.getAllByTestId('joined-card-findings').at(-1);
    expect(link).toHaveAttribute('href', '/research#learning');
    expect(link).toHaveTextContent('2 findings to read');
  });

  it('ends with the share footer button', () => {
    renderCard();

    const card = screen.getByTestId('joined-study-card');
    expect(card.lastElementChild?.tagName).toBe('BUTTON');
    expect(card.lastElementChild).toHaveTextContent('Click to share');
  });

  it('stretches to its grid cell with the section card classes', () => {
    renderCard();

    const card = screen.getByTestId('joined-study-card');
    expect(card.tagName).toBe('SECTION');
    expect(card).toHaveClass(
      'relative',
      'flex',
      'h-full',
      'flex-col',
      'gap-3',
      'rounded-lg',
      'border',
      'p-4'
    );
    expect(card.className).toContain('hover:ring-2');
    expect(card.className).toContain('focus-within:ring-2');
  });

  it('marks a closed study', () => {
    renderCard({ status: 'closed' });

    expect(screen.getByTestId('joined-card-status')).toHaveTextContent(
      'Closed'
    );
  });

  it('renders a loading placeholder instead of the card', () => {
    renderCard({ isLoading: true });

    expect(screen.getByTestId('joined-card-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('joined-study-card')).toBeNull();
  });
});
