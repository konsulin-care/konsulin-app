import type { FabAction } from '@/context/fabContext';
import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import { FhirExtensionUrls } from '@/utils/fhir/extensions';
import type { ResearchBatch } from '@/utils/fhir/research';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { Annotation } from 'fhir/r4';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ManageStudyView from '../manage-study-view';

const { mockDispatch, mockPush, mockUseBatchCounts } = vi.hoisted(() => ({
  mockDispatch: vi.fn(),
  mockPush: vi.fn(),
  mockUseBatchCounts: vi.fn()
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

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush })
}));

vi.mock('@/context/fabContext', () => ({
  useFab: () => ({
    dispatch: mockDispatch,
    state: { action: null, selection: null, menu: null, panelOpen: false }
  })
}));

vi.mock('@/services/api/research-counts', () => ({
  useBatchCounts: (batchId?: string) => mockUseBatchCounts(batchId)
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

/** Returns the last dispatched SET_ACTION config. */
function lastActionConfig() {
  const actions = mockDispatch.mock.calls
    .map(([action]) => action as FabAction)
    .filter(
      (action): action is Extract<FabAction, { type: 'SET_ACTION' }> =>
        action.type === 'SET_ACTION'
    );
  return actions.at(-1)?.config ?? null;
}

describe('ManageStudyView', () => {
  beforeEach(() => {
    mockDispatch.mockClear();
    mockPush.mockClear();
    mockUseBatchCounts.mockReturnValue({ data: 7, isLoading: false });
  });

  it('dispatches the update primary with an export secondary', () => {
    mockUseBatchCounts.mockReturnValue({ responses: 7, completions: 4 });
    render(<ManageStudyView study={makeStudy()} today={TODAY} />);

    const config = lastActionConfig();
    expect(config?.label).toBe('Update study');
    expect(config?.secondary).toHaveLength(1);
    expect(config?.secondary?.[0].label).toBe('Export data');

    act(() => {
      config?.onAction();
    });
    expect(mockPush).toHaveBeenCalledWith(
      '/research/edit?id=study-1&page=title'
    );
  });

  it('shows the coming-soon status when the export secondary runs', () => {
    render(<ManageStudyView study={makeStudy()} today={TODAY} />);

    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    const secondary = lastActionConfig()?.secondary?.[0];
    act(() => {
      secondary?.onAction();
    });

    expect(screen.getByRole('status')).toHaveTextContent(
      'Export is coming soon.'
    );
  });

  it('renders no Post finding button and clears the action on unmount', () => {
    const { unmount } = render(
      <ManageStudyView study={makeStudy()} today={TODAY} />
    );

    expect(
      screen.queryByRole('button', { name: 'Post finding' })
    ).not.toBeInTheDocument();

    unmount();

    expect(mockDispatch).toHaveBeenLastCalledWith({
      type: 'SET_ACTION',
      config: null
    });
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
