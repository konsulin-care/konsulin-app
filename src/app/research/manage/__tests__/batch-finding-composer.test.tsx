import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import type { ResearchBatch } from '@/utils/fhir/research';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import BatchFindingComposer from '../batch-finding-composer';

const { mockMutate, mockUsePostFinding, mockToastSuccess, mockOnDone } =
  vi.hoisted(() => ({
    mockMutate: vi.fn(),
    mockUsePostFinding: vi.fn(),
    mockToastSuccess: vi.fn(),
    mockOnDone: vi.fn()
  }));

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('react-toastify', () => ({
  toast: { success: mockToastSuccess }
}));

vi.mock('@/services/api/research-findings', () => {
  class TestStudyConflictError extends Error {}
  return {
    StudyConflictError: TestStudyConflictError,
    usePostFinding: () => mockUsePostFinding()
  };
});

const FIRST_BATCH: ResearchBatch = {
  id: 'batch-1',
  start: '2026-01-01',
  end: '2026-01-31',
  questionnaireIds: ['phq2']
};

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
    batches: [FIRST_BATCH, BATCH],
    currentBatch: BATCH,
    daysRemaining: 21
  };
}

/**
 * Renders the composer with controlled open state and the shared fixtures.
 *
 * @param initialOpen - Whether the composer starts expanded.
 * @param completions - Completion count handed to the composer.
 * @returns The render result.
 */
function renderComposer(initialOpen = false, completions = 5) {
  /**
   * Keeps the composer open state in React so the controlled props behave
   * like the timeline that owns the single open composer.
   *
   * @returns The composer element.
   */
  function Harness() {
    const [open, setOpen] = useState(initialOpen);
    return (
      <BatchFindingComposer
        study={makeStudy()}
        batch={BATCH}
        open={open}
        onOpenChange={setOpen}
        completions={completions}
        onDone={mockOnDone}
      />
    );
  }
  return render(<Harness />);
}

beforeEach(() => {
  vi.clearAllMocks();
  mockUsePostFinding.mockReturnValue({ mutate: mockMutate, isPending: false });
});

describe('BatchFindingComposer', () => {
  it('renders a collapsed inline prompt row with an avatar gutter that expands into the composer when activated', () => {
    renderComposer();

    expect(screen.queryByRole('textbox')).toBeNull();
    const prompt = screen.getByTestId('composer-prompt');
    expect(prompt).toHaveAttribute(
      'aria-label',
      'Post an update for this batch · Batch 2'
    );
    expect(prompt).toHaveTextContent('Post an update for batch 2');
    expect(prompt).toContainElement(
      screen.getByTestId('composer-prompt-gutter')
    );
    expect(prompt).not.toHaveClass('border');

    fireEvent.click(prompt);

    expect(screen.getByRole('textbox')).toBeInTheDocument();
    expect(
      screen.getByText('Markdown works: **bold**, lists and links.')
    ).toBeInTheDocument();
  });

  it('shows the remaining word budget and disables Post while the draft is empty or over the limit', () => {
    renderComposer(true);
    const post = screen.getByRole('button', { name: 'Post' });
    expect(screen.getByText('100 words left')).toBeInTheDocument();
    expect(post).toBeDisabled();

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'Sleep improved for most people' }
    });
    expect(screen.getByText('95 words left')).toBeInTheDocument();
    expect(post).toBeEnabled();

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'word '.repeat(100).trim() }
    });
    expect(screen.getByText('0 words left')).toBeInTheDocument();
    expect(post).toBeEnabled();

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'word '.repeat(101).trim() }
    });
    expect(screen.getByText('0 words left')).toBeInTheDocument();
    expect(post).toBeDisabled();
  });

  it('posts an append-mode finding on Cmd or Ctrl plus Enter and keeps the draft when Esc collapses the composer', () => {
    renderComposer(true);
    const textarea = screen.getByRole('textbox');
    fireEvent.change(textarea, {
      target: { value: 'Sleep improved for most people.' }
    });

    fireEvent.keyDown(textarea, { key: 'Escape' });

    expect(screen.queryByRole('textbox')).toBeNull();
    fireEvent.click(
      screen.getByRole('button', { name: /Post an update for this batch/ })
    );
    const reopened = screen.getByRole('textbox');
    expect(reopened).toHaveValue('Sleep improved for most people.');

    fireEvent.keyDown(reopened, { key: 'Enter', ctrlKey: true });
    expect(mockMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        studyId: 'study-1',
        batchId: 'batch-2',
        text: 'Sleep improved for most people.',
        authorReference: 'Practitioner/p1',
        authorDisplay: 'Dr. Ani',
        participantCount: 5,
        mode: 'append'
      }),
      expect.anything()
    );

    mockMutate.mockClear();
    fireEvent.keyDown(reopened, { key: 'Enter', metaKey: true });
    expect(mockMutate).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'append' }),
      expect.anything()
    );
  });
});
