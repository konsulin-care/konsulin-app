import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import type { ResearchBatch } from '@/utils/fhir/research';
import type { StudyFinding } from '@/utils/fhir/study-findings';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import BatchFindingComposer from '../batch-finding-composer';

const { mockUseBatchCounts, mockMutate, mockUsePostFinding, mockToastSuccess } =
  vi.hoisted(() => ({
    mockUseBatchCounts: vi.fn(),
    mockMutate: vi.fn(),
    mockUsePostFinding: vi.fn(),
    mockToastSuccess: vi.fn()
  }));

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('react-toastify', () => ({
  toast: { success: mockToastSuccess }
}));

vi.mock('@/services/api/research-counts', () => ({
  useBatchCounts: (batchId?: string) => mockUseBatchCounts(batchId)
}));

vi.mock('@/services/api/research-findings', () => {
  class TestStudyConflictError extends Error {}
  return {
    StudyConflictError: TestStudyConflictError,
    usePostFinding: () => mockUsePostFinding()
  };
});

const BATCH: ResearchBatch = {
  id: 'batch-2',
  start: '2026-02-01',
  end: '2026-02-28',
  questionnaireIds: ['phq2']
};

/**
 * Builds a study fixture with a principal investigator.
 *
 * @returns The study fixture.
 */
function makeStudy(): ResearchStudyWithBatches {
  return {
    study: {
      resourceType: 'ResearchStudy',
      id: 'study-1',
      status: 'active',
      title: 'Sleep and Mood',
      principalInvestigator: {
        reference: 'Practitioner/p1',
        display: 'Dr. Ani'
      }
    },
    batches: [BATCH],
    currentBatch: BATCH,
    daysRemaining: 21
  };
}

/**
 * Renders the composer with the shared fixtures.
 *
 * @param finding - Existing finding of the batch, when there is one.
 * @returns The render result.
 */
function renderComposer(finding?: StudyFinding) {
  return render(
    <BatchFindingComposer
      study={makeStudy()}
      batch={BATCH}
      finding={finding}
      onDone={vi.fn()}
    />
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockUseBatchCounts.mockReturnValue({ responses: 7, completions: 5 });
  mockUsePostFinding.mockReturnValue({ mutate: mockMutate, isPending: false });
});

describe('BatchFindingComposer', () => {
  it('shows the word counter as the researcher types', () => {
    renderComposer();
    expect(screen.getByText('0/100 words')).toBeInTheDocument();

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: '  Sleep improved for most people  ' }
    });

    expect(screen.getByText('5/100 words')).toBeInTheDocument();
  });

  it('prefills the existing finding text', () => {
    renderComposer({
      text: 'Anxiety dropped in the second batch.',
      time: '2026-03-01T10:00:00Z',
      edited: false
    });

    expect(screen.getByRole('textbox')).toHaveValue(
      'Anxiety dropped in the second batch.'
    );
    expect(screen.getByText('6/100 words')).toBeInTheDocument();
  });

  it('disables save for empty text and for text over 100 words', () => {
    renderComposer();
    const save = screen.getByRole('button', { name: 'Save finding' });
    expect(save).toBeDisabled();

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'word '.repeat(100).trim() }
    });
    expect(screen.getByText('100/100 words')).toBeInTheDocument();
    expect(save).toBeEnabled();

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'word '.repeat(101).trim() }
    });
    expect(screen.getByText('101/100 words')).toBeInTheDocument();
    expect(save).toBeDisabled();
  });

  it('posts the text with the batch id and its completions', () => {
    renderComposer();
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'Sleep improved for most people.' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save finding' }));

    expect(mockMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        studyId: 'study-1',
        batchId: 'batch-2',
        text: 'Sleep improved for most people.',
        authorReference: 'Practitioner/p1',
        authorDisplay: 'Dr. Ani',
        participantCount: 5
      }),
      expect.anything()
    );
  });
});
