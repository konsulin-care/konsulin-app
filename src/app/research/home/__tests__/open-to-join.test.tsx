import type { QuestionnaireInfo } from '@/services/api/research';
import type { StudyProgress } from '@/utils/fhir/research';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OpenToJoin, { type OpenToJoinProps } from '../open-to-join';

const mockUseBatchCounts = vi.hoisted(() => vi.fn());

vi.mock('@/services/api/research-counts', async importOriginal => {
  const actual =
    await importOriginal<typeof import('@/services/api/research-counts')>();
  return {
    ...actual,
    useBatchCounts: (batchId?: string) => mockUseBatchCounts(batchId)
  };
});

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

const KONSULIN_ORG = 'konsulin-org';

const TITLE_MAP: ReadonlyMap<string, QuestionnaireInfo> = new Map([
  ['phq2', { title: 'PHQ-2', durationMinutes: 10 }]
]);

/**
 * Builds a catalogue study fixture with three batches, the first open.
 *
 * @param id - Study id.
 * @param title - Study title.
 * @param sponsor - Sponsor display and reference, when any.
 * @returns The study progress fixture.
 */
function makeProgress(
  id: string,
  title: string,
  sponsor?: { display: string; reference: string }
): StudyProgress {
  const batch = {
    id: `${id}-batch-1`,
    start: '2026-08-01',
    end: '2026-08-31',
    questionnaireIds: ['phq2']
  };
  const later = [
    { id: `${id}-batch-2`, start: '2026-09-01', end: '2026-09-28' },
    { id: `${id}-batch-3`, start: '2026-10-01', end: '2026-10-28' }
  ].map(batch => ({ ...batch, questionnaireIds: [] }));
  return {
    study: {
      resourceType: 'ResearchStudy',
      id,
      status: 'active',
      title,
      principalInvestigator: { display: `Lead ${id}` },
      ...(sponsor ? { sponsor } : {})
    },
    batches: [batch, ...later],
    currentBatch: batch,
    completedCount: 0,
    totalCount: 1,
    isComplete: false,
    firstUncompletedQuestionnaireId: 'phq2',
    completedQuestionnaireIds: [],
    history: []
  };
}

const KONSULIN_STUDY = (index: number) =>
  makeProgress(`konsulin-${index}`, `Konsulin study ${index}`, {
    display: 'Konsulin',
    reference: `Organization/${KONSULIN_ORG}`
  });

const OTHER_STUDY = (index: number) =>
  makeProgress(`other-${index}`, `Other study ${index}`, {
    display: 'University Lab',
    reference: 'Organization/university'
  });

/**
 * Renders the open-to-join shelves with defaults for the option under test.
 *
 * @param overrides - Prop overrides.
 * @returns The render result.
 */
function renderSection(overrides: Partial<OpenToJoinProps> = {}) {
  return render(
    <OpenToJoin
      studies={[]}
      joinedIds={[]}
      konsulinOrganizationId={KONSULIN_ORG}
      titleMap={TITLE_MAP}
      {...overrides}
    />
  );
}

beforeEach(() => {
  mockUseBatchCounts.mockReset();
  mockUseBatchCounts.mockReturnValue({ responses: 0, completions: 0 });
});

describe('OpenToJoin', () => {
  it('shows at most three unjoined studies per shelf', () => {
    renderSection({
      studies: [
        KONSULIN_STUDY(1),
        KONSULIN_STUDY(2),
        KONSULIN_STUDY(3),
        KONSULIN_STUDY(4),
        OTHER_STUDY(1),
        OTHER_STUDY(2),
        OTHER_STUDY(3),
        OTHER_STUDY(4)
      ]
    });

    expect(
      screen.getByRole('heading', { name: 'By Konsulin' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'From other research groups' })
    ).toBeInTheDocument();
    expect(screen.getByText('Konsulin study 1')).toBeInTheDocument();
    expect(screen.getByText('Konsulin study 3')).toBeInTheDocument();
    expect(screen.queryByText('Konsulin study 4')).toBeNull();
    expect(screen.getByText('Other study 1')).toBeInTheDocument();
    expect(screen.getByText('Other study 3')).toBeInTheDocument();
    expect(screen.queryByText('Other study 4')).toBeNull();
  });

  it('renders shelf headings with the section title class', () => {
    renderSection({
      studies: [KONSULIN_STUDY(1), OTHER_STUDY(1)]
    });

    for (const name of ['By Konsulin', 'From other research groups']) {
      const heading = screen.getByRole('heading', { name });
      expect(heading).toHaveClass('text-section-title');
      expect(heading).not.toHaveClass('text-base', 'font-bold');
    }
  });

  it('skips studies the participant has already joined', () => {
    renderSection({
      studies: [
        KONSULIN_STUDY(1),
        makeProgress('joined', 'Joined study', {
          display: 'University Lab',
          reference: 'Organization/university'
        })
      ],
      joinedIds: ['joined']
    });

    expect(screen.getByText('Konsulin study 1')).toBeInTheDocument();
    expect(screen.queryByText('Joined study')).toBeNull();
  });

  it('shows the total count on the browse-all link to every study', () => {
    renderSection({
      studies: [
        KONSULIN_STUDY(1),
        KONSULIN_STUDY(2),
        KONSULIN_STUDY(3),
        KONSULIN_STUDY(4),
        OTHER_STUDY(1),
        OTHER_STUDY(2)
      ]
    });

    expect(
      screen.getByRole('link', { name: 'Browse all 6 studies' })
    ).toHaveAttribute('href', '/studies');
  });

  it('links its title to the study and renders no View study button', () => {
    renderSection({ studies: [KONSULIN_STUDY(1)] });

    expect(
      screen.getByRole('link', { name: 'Konsulin study 1' })
    ).toHaveAttribute('href', '/study?id=konsulin-1');
    expect(screen.queryByRole('button', { name: 'View study' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'View study' })).toBeNull();
  });

  it('shows the published finding count as a reason to join', () => {
    const study = KONSULIN_STUDY(1);
    renderSection({
      studies: [
        {
          ...study,
          study: {
            ...study.study,
            note: [
              { text: 'Sleep improved.', time: '2026-07-05T10:00:00Z' },
              { text: 'Mood held steady.', time: '2026-07-06T10:00:00Z' }
            ]
          }
        }
      ]
    });

    expect(screen.getByTestId('open-card-findings')).toHaveTextContent(
      '2 findings to read'
    );
  });

  it('shows no findings line when the study published none', () => {
    renderSection({ studies: [KONSULIN_STUDY(1)] });

    expect(screen.queryByTestId('open-card-findings')).toBeNull();
  });

  it('shows the batch position and time estimate as its meta line', () => {
    renderSection({ studies: [KONSULIN_STUDY(1)] });

    expect(screen.getByText('Batch 1 of 3 · about 10 min')).toBeInTheDocument();
  });

  it('ends with the share footer button', () => {
    renderSection({ studies: [KONSULIN_STUDY(1)] });

    const card = screen.getByTestId('open-to-join-card');
    const footer = screen.getByRole('button', { name: 'Click to share' });
    expect(card.lastElementChild).toBe(footer);
  });

  it('shows how many people took part once the floor is met', () => {
    mockUseBatchCounts.mockReturnValue({ responses: 12, completions: 12 });
    renderSection({ studies: [KONSULIN_STUDY(1)] });

    expect(mockUseBatchCounts).toHaveBeenCalledWith('konsulin-1-batch-1');
    expect(screen.getByText('12 people took part')).toBeInTheDocument();
  });

  it('hides the took-part line below the anonymity floor', () => {
    mockUseBatchCounts.mockReturnValue({ responses: 4, completions: 4 });
    renderSection({ studies: [KONSULIN_STUDY(1)] });

    expect(screen.queryByText(/people took part/)).toBeNull();
  });

  it('does not render a shelf without studies', () => {
    renderSection({ studies: [KONSULIN_STUDY(1)] });

    expect(
      screen.getByRole('heading', { name: 'By Konsulin' })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'From other research groups' })
    ).toBeNull();
  });
});
