import { StudyConflictError } from '@/services/api/research-findings';
import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import { FhirExtensionUrls } from '@/utils/fhir/extensions';
import type { ResearchBatch } from '@/utils/fhir/research';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import FindingDrawer from '../finding-drawer';

const {
  mockUseBatchParticipantCount,
  mockMutate,
  mockUsePostFinding,
  mockToastSuccess
} = vi.hoisted(() => ({
  mockUseBatchParticipantCount: vi.fn(),
  mockMutate: vi.fn(),
  mockUsePostFinding: vi.fn(),
  mockToastSuccess: vi.fn()
}));

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('@/lib/locale', () => ({ useLocale: () => 'en' }));

vi.mock('react-toastify', () => ({
  toast: { success: mockToastSuccess }
}));

vi.mock('@/services/api/research-counts', () => ({
  useBatchParticipantCount: (batch: ResearchBatch | null) =>
    mockUseBatchParticipantCount(batch)
}));

vi.mock('@/services/api/research-findings', () => {
  class TestStudyConflictError extends Error {}
  return {
    StudyConflictError: TestStudyConflictError,
    usePostFinding: () => mockUsePostFinding()
  };
});

const TODAY = '2026-03-10';

/** Batch window fixture. */
function batch(id: string, start: string, end: string): ResearchBatch {
  return { id, start, end, questionnaireIds: ['phq2'] };
}

const CLOSED_WITH_FINDING = batch('batch-1', '2026-01-01', '2026-01-31');
const CLOSED_WITHOUT_FINDING = batch('batch-2', '2026-02-01', '2026-02-28');
const OPEN = batch('batch-3', '2026-03-01', '2026-03-31');
const UPCOMING = batch('batch-4', '2026-04-01', '2026-04-30');

/**
 * Builds a study with closed, open and upcoming batches.
 *
 * @param note - Study notes carrying the findings.
 * @returns The study fixture.
 */
function makeStudy(
  note: ResearchStudyWithBatches['study']['note'] = []
): ResearchStudyWithBatches {
  return {
    study: {
      resourceType: 'ResearchStudy',
      id: 'study-1',
      status: 'active',
      title: 'Sleep and Mood',
      principalInvestigator: {
        reference: 'Practitioner/p1',
        display: 'Dr. Ani'
      },
      note
    },
    batches: [CLOSED_WITH_FINDING, CLOSED_WITHOUT_FINDING, OPEN, UPCOMING],
    currentBatch: OPEN,
    daysRemaining: 21
  };
}

/** Note mapping a finding to the first closed batch. */
const MAPPED_NOTE = {
  text: 'Sleep improved for most participants.',
  time: '2026-02-01T10:00:00Z',
  extension: [
    {
      url: FhirExtensionUrls.findingBatch,
      valueReference: { reference: 'PlanDefinition/batch-1' }
    },
    {
      url: FhirExtensionUrls.findingParticipantCount,
      valueInteger: 12
    }
  ]
};

/** Study whose first closed batch has a finding and second has none. */
function studyWithFirstClosedFinding(): ResearchStudyWithBatches {
  return makeStudy([MAPPED_NOTE]);
}

/** Study whose closed batches already have findings. */
function studyWithClosedFindings(): ResearchStudyWithBatches {
  return makeStudy([
    MAPPED_NOTE,
    {
      text: 'Anxiety dropped in the second batch.',
      time: '2026-03-01T10:00:00Z',
      extension: [
        {
          url: FhirExtensionUrls.findingBatch,
          valueReference: { reference: 'PlanDefinition/batch-2' }
        }
      ]
    }
  ]);
}

/**
 * Configures the post-finding mutation mock.
 *
 * @param state - Partial mutation state merged over the defaults.
 * @returns Nothing.
 */
function setMutationState(state: Record<string, unknown>): void {
  mockUsePostFinding.mockReturnValue({
    mutate: mockMutate,
    isPending: false,
    isSuccess: false,
    error: null,
    ...state
  });
}

describe('FindingDrawer', () => {
  beforeEach(() => {
    mockUseBatchParticipantCount.mockReset();
    mockMutate.mockReset();
    mockUsePostFinding.mockReset();
    mockToastSuccess.mockReset();
    mockUseBatchParticipantCount.mockReturnValue({
      data: 7,
      isLoading: false
    });
    setMutationState({});
  });

  it('lists only started batches and defaults to the earliest closed batch without a finding', () => {
    render(
      <FindingDrawer
        study={studyWithFirstClosedFinding()}
        open
        onClose={vi.fn()}
        today={TODAY}
      />
    );

    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.queryByText(/Batch 4/)).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Batch 2/ })).toBeChecked();
    expect(screen.getByText('Post a finding')).toBeInTheDocument();
  });

  it('honours the given batchId over the default', () => {
    render(
      <FindingDrawer
        study={makeStudy()}
        open
        onClose={vi.fn()}
        batchId={OPEN.id}
        today={TODAY}
      />
    );

    expect(screen.getByRole('radio', { name: /Batch 3/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /Batch 2/ })).not.toBeChecked();
  });

  it('defaults to the open batch when every closed batch has a finding', () => {
    render(
      <FindingDrawer
        study={studyWithClosedFindings()}
        open
        onClose={vi.fn()}
        today={TODAY}
      />
    );

    expect(screen.getByRole('radio', { name: /Batch 3/ })).toBeChecked();
  });

  it('prefills text and count from the selected batch finding', () => {
    render(
      <FindingDrawer
        study={studyWithClosedFindings()}
        open
        onClose={vi.fn()}
        batchId={CLOSED_WITH_FINDING.id}
        today={TODAY}
      />
    );

    expect(
      screen.getByLabelText('What did you learn, and how sure are you?')
    ).toHaveValue('Sleep improved for most participants.');
    expect(
      screen.getByLabelText('Based on how many participants?')
    ).toHaveValue(12);
    expect(screen.getByText('Edit finding')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Save changes' })
    ).toBeInTheDocument();
  });

  it('prefills the count from the batch response count when there is no finding', () => {
    render(
      <FindingDrawer
        study={studyWithFirstClosedFinding()}
        open
        onClose={vi.fn()}
        today={TODAY}
      />
    );

    expect(
      screen.getByLabelText('Based on how many participants?')
    ).toHaveValue(7);
    expect(mockUseBatchParticipantCount).toHaveBeenCalledWith(
      CLOSED_WITHOUT_FINDING
    );
  });

  it('posts the selected batch, text and participant count', () => {
    render(
      <FindingDrawer study={makeStudy()} open onClose={vi.fn()} today={TODAY} />
    );

    fireEvent.click(screen.getByRole('radio', { name: /Batch 1/ }));
    fireEvent.change(
      screen.getByLabelText('What did you learn, and how sure are you?'),
      { target: { value: 'Sleep improved for most participants.' } }
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Post to participants' })
    );

    expect(mockMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        studyId: 'study-1',
        batchId: CLOSED_WITH_FINDING.id,
        text: 'Sleep improved for most participants.',
        participantCount: 7,
        authorReference: 'Practitioner/p1',
        authorDisplay: 'Dr. Ani'
      }),
      expect.anything()
    );
  });

  it('shows the conflict alert when the study changed on the server', () => {
    setMutationState({ error: new StudyConflictError('study-1') });

    render(
      <FindingDrawer study={makeStudy()} open onClose={vi.fn()} today={TODAY} />
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'This study changed while you were writing. Reload and try again.'
    );
  });
});
