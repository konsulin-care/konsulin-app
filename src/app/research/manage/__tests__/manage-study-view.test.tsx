import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import { FhirExtensionUrls } from '@/utils/fhir/extensions';
import type { ResearchBatch } from '@/utils/fhir/research';
import { fireEvent, render, screen } from '@testing-library/react';
import type { Annotation } from 'fhir/r4';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ManageStudyView from '../manage-study-view';

const { mockUseStudyParticipantCount, mockUseBatchParticipantCount } =
  vi.hoisted(() => ({
    mockUseStudyParticipantCount: vi.fn(),
    mockUseBatchParticipantCount: vi.fn()
  }));

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('@/lib/locale', () => ({ useLocale: () => 'en' }));

vi.mock('@/hooks/useMediaQuery', () => ({
  useMediaQuery: () => false
}));

vi.mock('@/hooks/useShareStudy', () => ({
  useShareStudy: () => ({ handleShare: vi.fn() })
}));

vi.mock('react-toastify', () => ({
  toast: { success: vi.fn() }
}));

vi.mock('@/services/api/research-counts', () => ({
  useStudyParticipantCount: (studyId?: string) =>
    mockUseStudyParticipantCount(studyId),
  useBatchParticipantCount: (batch: ResearchBatch | null) =>
    mockUseBatchParticipantCount(batch)
}));

vi.mock('../finding-drawer', () => ({
  default: ({ open, batchId }: { open: boolean; batchId?: string }) =>
    open ? (
      <div data-testid='finding-drawer' data-batch-id={batchId ?? ''} />
    ) : null
}));

const TODAY = '2026-02-10';

/** Builds a batch window fixture. */
function batch(id: string, start: string, end: string): ResearchBatch {
  return { id, start, end, questionnaireIds: ['phq2'] };
}

/** Builds a note mapped to a batch. */
function batchNote(batchId: string, text: string): Annotation {
  return {
    text,
    time: '2026-02-01T10:00:00Z',
    extension: [
      {
        url: FhirExtensionUrls.findingBatch,
        valueReference: { reference: `PlanDefinition/${batchId}` }
      }
    ]
  };
}

/**
 * Builds a study fixture with the given notes.
 *
 * @param notes - Findings stored on the study.
 * @returns The study fixture.
 */
function makeStudy(notes: Annotation[] = []): ResearchStudyWithBatches {
  return {
    study: {
      resourceType: 'ResearchStudy',
      id: 'study-1',
      status: 'active',
      title: 'Sleep and Mood',
      sponsor: { display: 'Konsulin Lab' },
      note: notes
    },
    batches: [batch('batch-1', '2026-01-01', '2026-01-31')],
    currentBatch: null,
    daysRemaining: 0
  };
}

/** Study whose only batch has not started yet. */
const UPCOMING = {
  ...makeStudy(),
  batches: [batch('batch-1', '2026-03-01', '2026-03-31')]
};

/**
 * Counts the buttons rendered with the turquoise action variant.
 *
 * @returns The number of action-variant buttons.
 */
function countActionButtons(): number {
  return screen
    .queryAllByRole('button')
    .filter(button => button.classList.contains('bg-secondary')).length;
}

describe('ManageStudyView', () => {
  beforeEach(() => {
    mockUseStudyParticipantCount.mockReturnValue({
      data: 12,
      isLoading: false
    });
    mockUseBatchParticipantCount.mockReturnValue({
      data: 7,
      isLoading: false
    });
  });

  it('renders exactly one action-variant button, Post finding', () => {
    render(<ManageStudyView study={makeStudy()} today={TODAY} />);

    expect(countActionButtons()).toBe(1);
    const button = screen.getByRole('button', { name: 'Post finding' });
    expect(button).toHaveClass('bg-secondary');
    expect(button).toBeEnabled();
  });

  it('disables Post finding when no batch has started', () => {
    render(<ManageStudyView study={UPCOMING} today={TODAY} />);

    expect(screen.getByRole('button', { name: 'Post finding' })).toBeDisabled();
  });

  it('opens the finding drawer without a preselected batch', () => {
    render(<ManageStudyView study={makeStudy()} today={TODAY} />);

    expect(screen.queryByTestId('finding-drawer')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Post finding' }));

    expect(screen.getByTestId('finding-drawer')).toHaveAttribute(
      'data-batch-id',
      ''
    );
  });

  it('opens the finding drawer preselected to the batch of a Write action', () => {
    render(<ManageStudyView study={makeStudy()} today={TODAY} />);

    fireEvent.click(screen.getByRole('button', { name: 'Write finding' }));

    expect(screen.getByTestId('finding-drawer')).toHaveAttribute(
      'data-batch-id',
      'batch-1'
    );
  });

  it('opens the finding drawer preselected to the batch of an Edit action', () => {
    render(
      <ManageStudyView
        study={makeStudy([batchNote('batch-1', 'Improved sleep')])}
        today={TODAY}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Edit finding' }));

    expect(screen.getByTestId('finding-drawer')).toHaveAttribute(
      'data-batch-id',
      'batch-1'
    );
  });

  it('renders no overview, findings, share, edit or export cards', () => {
    render(<ManageStudyView study={makeStudy()} today={TODAY} />);

    for (const testId of [
      'overview-card',
      'findings-card',
      'share-card',
      'edit-card',
      'export-card'
    ]) {
      expect(screen.queryByTestId(testId)).not.toBeInTheDocument();
    }
  });
});
