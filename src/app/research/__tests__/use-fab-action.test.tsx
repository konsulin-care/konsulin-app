import type { ActionConfig } from '@/components/fab/types';
import { FabProvider, useFab } from '@/context/fabContext';
import type { StudyProgress } from '@/utils/fhir/research';
import { render, screen, waitFor } from '@testing-library/react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useMemo } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ResearchFormActionsProvider,
  type ResearchFormActions
} from '../research-form-actions-context';
import { useResearchFabAction } from '../use-fab-action';
import { makeStudyProgress } from './research-fixtures';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('next/navigation', () => ({
  usePathname: vi.fn().mockReturnValue('/research/register'),
  useSearchParams: vi
    .fn()
    .mockReturnValue(
      new URLSearchParams('page=title') as unknown as ReturnType<
        typeof useSearchParams
      >
    )
}));

/** Mutable holder for the latest FAB action config. */
interface Probe {
  current: ActionConfig | null;
}

/** Reads FAB action config from context. */
function FabStateReader() {
  const { state } = useFab();
  const action = state.action;
  const iconName = action?.icon?.displayName ?? action?.icon?.name ?? 'unknown';
  return (
    <div>
      <span data-testid='fab-label'>{action?.label ?? 'none'}</span>
      <span data-testid='fab-bar-label'>{action?.barLabel ?? 'none'}</span>
      <span data-testid='fab-disabled'>
        {String(action?.disabled ?? false)}
      </span>
      <span data-testid='fab-icon'>{iconName}</span>
    </div>
  );
}

/** Captures the latest FAB action config without rendering UI. */
function FabActionProbe({ probe }: { probe: Probe }) {
  const { state } = useFab();
  probe.current = state.action;
  return null;
}

/** Hook caller whose role and probe can change between renders. */
function HookHarness({
  isResearcher = true,
  activeStudy = null,
  probe,
  showState = false
}: {
  isResearcher?: boolean;
  activeStudy?: StudyProgress | null;
  probe?: Probe;
  showState?: boolean;
}) {
  const router = useMemo(() => ({ push: vi.fn() }), []);
  const participate = useMemo(
    () => () => {
      /* noop */
    },
    []
  );

  useResearchFabAction({ isResearcher, activeStudy, participate, router });

  if (showState) return <FabStateReader />;
  return probe ? <FabActionProbe probe={probe} /> : null;
}

/** Render a hook caller inside the FAB provider. */
function renderWithFab(ui: React.ReactElement) {
  return render(<FabProvider>{ui}</FabProvider>);
}

/** Render a form hook caller with the given actions and return its probe. */
function renderFormAction(value: ResearchFormActions): Probe {
  const probe: Probe = { current: null };
  renderWithFab(
    <ResearchFormActionsProvider value={value}>
      <HookHarness probe={probe} />
    </ResearchFormActionsProvider>
  );
  return probe;
}

/** Render the visible FAB state for the given form actions. */
function renderFormState(value: ResearchFormActions) {
  renderWithFab(
    <ResearchFormActionsProvider value={value}>
      <HookHarness showState />
    </ResearchFormActionsProvider>
  );
}

/** Point the mocked search params at a wizard page. */
function setPage(page: string) {
  vi.mocked(useSearchParams).mockReturnValue(
    new URLSearchParams(`page=${page}`) as unknown as ReturnType<
      typeof useSearchParams
    >
  );
}

describe('useResearchFabAction on the participant home', () => {
  beforeEach(() => {
    vi.mocked(usePathname).mockReturnValue('/research');
  });

  afterEach(() => {
    vi.mocked(usePathname).mockReturnValue('/research/register');
  });

  it('does not replace the existing action for a patient with an active study', async () => {
    const researcherProbe: Probe = { current: null };
    const patientProbe: Probe = { current: null };
    const study = makeStudyProgress();

    renderWithFab(
      <>
        <HookHarness probe={researcherProbe} />
        <HookHarness
          isResearcher={false}
          activeStudy={study}
          probe={patientProbe}
        />
      </>
    );
    const researcherAction = researcherProbe.current;
    expect(researcherAction?.label).toBe('Register Survey');

    await waitFor(() => {
      expect(patientProbe.current).toBe(researcherAction);
    });
  });
});

describe('useResearchFabAction on the research list page', () => {
  afterEach(() => {
    vi.mocked(usePathname).mockReturnValue('/research/register');
  });

  it('labels the researcher action with the register_survey message', () => {
    vi.mocked(usePathname).mockReturnValue('/research');
    const probe: Probe = { current: null };

    renderWithFab(<HookHarness probe={probe} />);

    expect(probe.current?.label).toBe('Register Survey');
  });
});

describe('useResearchFabAction on research form pages', () => {
  afterEach(() => {
    setPage('title');
  });

  it.each([true, false])(
    'dispatches an icon-only next_step action disabled=%s on the title page',
    async canAdvance => {
      renderFormState({ canAdvance, onAdvance: vi.fn(), onSubmit: vi.fn() });

      await waitFor(() => {
        expect(screen.getByTestId('fab-bar-label')).toHaveTextContent('Next');
      });

      expect(screen.getByTestId('fab-label')).toHaveTextContent('none');
      expect(screen.getByTestId('fab-disabled')).toHaveTextContent(
        String(!canAdvance)
      );
    }
  );

  it.each(['title', 'questionnaire', 'batch'])(
    'dispatches Next that calls onAdvance when page=%s in create mode',
    async page => {
      setPage(page);

      const onAdvance = vi.fn();
      const probe = renderFormAction({
        mode: 'create',
        canAdvance: true,
        onAdvance,
        onSubmit: vi.fn()
      });

      await waitFor(() => {
        expect(probe.current?.barLabel).toBe('Next');
      });

      expect(probe.current?.label).toBeUndefined();
      probe.current?.onAction();
      expect(onAdvance).toHaveBeenCalledTimes(1);
    }
  );

  it('dispatches Submit that calls onSubmit when page=review in create mode', async () => {
    setPage('review');

    const onSubmit = vi.fn();
    const probe = renderFormAction({
      mode: 'create',
      canAdvance: true,
      onAdvance: vi.fn(),
      onSubmit
    });

    await waitFor(() => {
      expect(probe.current?.label).toBe('Submit');
    });

    probe.current?.onAction();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it.each(['title', 'questionnaire', 'batch', 'review'])(
    'dispatches an Update study primary on page=%s in edit mode',
    async page => {
      setPage(page);

      const onSubmit = vi.fn();
      const onAdvance = vi.fn();
      const probe = renderFormAction({
        mode: 'edit',
        canAdvance: true,
        onAdvance,
        onSubmit
      });

      await waitFor(() => {
        expect(probe.current?.label).toBe('Update study');
      });

      probe.current?.onAction();
      expect(onSubmit).toHaveBeenCalledTimes(1);

      if (page === 'review') {
        expect(probe.current?.secondary).toBeUndefined();
        return;
      }

      expect(probe.current?.secondary?.[0]?.label).toBe('Next');
      probe.current?.secondary?.[0]?.onAction();
      expect(onAdvance).toHaveBeenCalledTimes(1);
    }
  );

  it('defaults to create mode when mode is omitted', async () => {
    setPage('title');

    const probe = renderFormAction({
      canAdvance: true,
      onAdvance: vi.fn(),
      onSubmit: vi.fn()
    });

    await waitFor(() => {
      expect(probe.current?.barLabel).toBe('Next');
    });

    expect(probe.current?.label).toBeUndefined();
  });
});
