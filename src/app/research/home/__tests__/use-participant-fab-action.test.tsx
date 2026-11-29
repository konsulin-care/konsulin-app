vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

import {
  makeStudyProgress,
  TITLE_MAP
} from '@/app/research/__tests__/research-fixtures';
import { FabProvider, useFab } from '@/context/fabContext';
import type { UpNextItem } from '@/utils/fhir/research-queue';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useParticipantFabAction } from '../use-participant-fab-action';

const { mockPush } = vi.hoisted(() => ({ mockPush: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush })
}));

const STUDY = makeStudyProgress();

/** Builds one up-next queue item for the given questionnaire. */
function makeItem(questionnaireId: string): UpNextItem {
  return {
    questionnaireId,
    studies: [STUDY],
    leadStudy: STUDY,
    closesOn: '2026-08-31'
  };
}

/** Renders the dispatched label and a button that runs the action. */
function FabReader() {
  const { state } = useFab();
  const action = state.action;
  return (
    <div>
      <span data-testid='fab-label'>{action?.label ?? 'none'}</span>
      <button type='button' data-testid='fab-run' onClick={action?.onAction}>
        run
      </button>
    </div>
  );
}

/** Mounts the hook inside a real FAB provider. */
function Harness({
  queue,
  onStart,
  titleMap
}: Readonly<{
  queue: readonly UpNextItem[];
  onStart: (study: typeof STUDY, questionnaireId: string) => void;
  titleMap?: typeof TITLE_MAP;
}>) {
  useParticipantFabAction({ queue, onStart, titleMap });
  return <FabReader />;
}

/** Mounts the hook only, rendering nothing. */
function HookOnly({
  queue,
  onStart
}: Readonly<{
  queue: readonly UpNextItem[];
  onStart: (study: typeof STUDY, questionnaireId: string) => void;
}>) {
  useParticipantFabAction({ queue, onStart });
  return null;
}

/** Mounts the hook behind a toggle so the reader survives the unmount. */
function ToggleHarness() {
  const [mounted, setMounted] = useState(true);
  return (
    <div>
      {mounted ? (
        <HookOnly queue={[makeItem('phq2')]} onStart={vi.fn()} />
      ) : null}
      <FabReader />
      <button type='button' onClick={() => setMounted(false)}>
        hide
      </button>
    </div>
  );
}

describe('useParticipantFabAction', () => {
  it('starts the queued questionnaire with a Start label', () => {
    const onStart = vi.fn();
    render(
      <FabProvider>
        <Harness queue={[makeItem('phq2')]} onStart={onStart} />
      </FabProvider>
    );

    expect(screen.getByTestId('fab-label')).toHaveTextContent('Start');
    fireEvent.click(screen.getByTestId('fab-run'));

    expect(onStart).toHaveBeenCalledWith(STUDY, 'phq2');
  });

  it('includes the duration when the questionnaire info is known', () => {
    render(
      <FabProvider>
        <Harness
          queue={[makeItem('phq2')]}
          onStart={vi.fn()}
          titleMap={TITLE_MAP}
        />
      </FabProvider>
    );

    expect(screen.getByTestId('fab-label')).toHaveTextContent(
      'Start, about 8 min'
    );
  });

  it('browses studies when the queue is empty', () => {
    mockPush.mockReset();
    render(
      <FabProvider>
        <Harness queue={[]} onStart={vi.fn()} />
      </FabProvider>
    );

    expect(screen.getByTestId('fab-label')).toHaveTextContent('Browse studies');
    fireEvent.click(screen.getByTestId('fab-run'));

    expect(mockPush).toHaveBeenCalledWith('/studies');
  });

  it('clears the action on unmount', () => {
    render(
      <FabProvider>
        <ToggleHarness />
      </FabProvider>
    );

    expect(screen.getByTestId('fab-label')).toHaveTextContent('Start');
    fireEvent.click(screen.getByRole('button', { name: 'hide' }));

    expect(screen.getByTestId('fab-label')).toHaveTextContent('none');
  });
});
