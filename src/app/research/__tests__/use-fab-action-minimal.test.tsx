import { FabProvider, useFab } from '@/context/fabContext';
import { render, screen, waitFor } from '@testing-library/react';
import { useMemo, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ResearchFormActionsProvider } from '../research-form-actions-context';
import { useResearchFabAction } from '../use-fab-action';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('next/navigation', () => ({
  usePathname: vi.fn().mockReturnValue('/research/register'),
  useSearchParams: vi.fn().mockReturnValue({
    get: vi.fn().mockReturnValue('title')
  })
}));

function FabStateReader() {
  const { state } = useFab();
  const action = state.action;
  return (
    <div>
      <span data-testid='fab-label'>{action?.label ?? 'none'}</span>
      <span data-testid='fab-bar-label'>{action?.barLabel ?? 'none'}</span>
      <span data-testid='fab-disabled'>
        {String(action?.disabled ?? false)}
      </span>
    </div>
  );
}

function HookCaller({ push }: { push: { push: (url: string) => void } }) {
  const router = useMemo(() => push, [push]);
  const participate = useMemo(() => () => {}, []);

  useResearchFabAction({
    isResearcher: true,
    activeStudy: null,
    participate,
    router
  });

  return null;
}

function Wrapper({ children }: { children: ReactNode }) {
  const value = useMemo(
    () => ({
      onAdvance: vi.fn(),
      onSubmit: vi.fn()
    }),
    []
  );

  return (
    <FabProvider>
      <ResearchFormActionsProvider value={value}>
        {children}
        <FabStateReader />
      </ResearchFormActionsProvider>
    </FabProvider>
  );
}

describe('useResearchFabAction', () => {
  it('dispatches Next enabled on the title page even when required fields are empty', async () => {
    const push = vi.fn();

    render(
      <Wrapper>
        <HookCaller push={{ push }} />
      </Wrapper>
    );

    await waitFor(() => {
      expect(screen.getByTestId('fab-bar-label')).toHaveTextContent('Next');
    });

    expect(screen.getByTestId('fab-label')).toHaveTextContent('none');
    expect(screen.getByTestId('fab-disabled')).toHaveTextContent('false');
  });
});
