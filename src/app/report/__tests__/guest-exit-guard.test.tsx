import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

const claim = vi.fn();
const claimParams = vi.fn();
vi.mock('@/hooks/useClaimReport', () => ({
  useClaimReport: (params: unknown) => {
    claimParams(params);
    return claim;
  }
}));

const mockPush = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, replace: vi.fn() })
}));

import type { ResearchBatch } from '@/utils/fhir/research';

import { GuestExitGuard } from '../guest-exit-guard';

const NEXT_BATCH: ResearchBatch = {
  id: 'b2',
  start: '2026-09-01',
  end: '2026-09-30',
  questionnaireIds: ['phq-9']
};

/** Installs a desktop matchMedia stub so AppDrawer renders its dialog. */
function stubDesktopMatchMedia(): void {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('min-width: 768px'),
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false
    }))
  );
}

/** Clicks an internal anchor so the guard captures the pending navigation. */
function clickLeaveLink(href = '/studies'): void {
  const anchor = document.createElement('a');
  anchor.setAttribute('href', href);
  document.body.appendChild(anchor);
  act(() => {
    anchor.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true })
    );
  });
}

describe('GuestExitGuard', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/report?id=s1');
    document.body.innerHTML = '';
    stubDesktopMatchMedia();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('shows the guard copy, benefits and countdown, and saves via the claim flow', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-01T00:00:00Z'));
    const deadline = Date.now() + 3_723_000;

    render(
      <GuestExitGuard
        studyId='s1'
        nextBatch={NEXT_BATCH}
        deadline={deadline}
        enabled
      />
    );
    clickLeaveLink();

    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByText('Save your report before you go?')
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        'Your answers still count toward the study, but this report can only be linked to you while the save window is open.'
      )
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("Receive the study's findings")
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText('Compare your scores in later batches')
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText('Get reminded when the next batch opens')
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('timer')).toHaveTextContent('01:02:03');

    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Save my report' })
    );

    expect(claimParams).toHaveBeenCalledWith({ path: '/report?id=s1' });
    expect(claim).toHaveBeenCalledTimes(1);
  });

  it('completes a pending link navigation when leaving without saving', () => {
    render(
      <GuestExitGuard
        studyId='s1'
        nextBatch={NEXT_BATCH}
        deadline={Date.now() + 60_000}
        enabled
      />
    );
    clickLeaveLink('/studies');

    fireEvent.click(
      screen.getByRole('button', { name: 'Leave without saving' })
    );

    expect(mockPush).toHaveBeenCalledWith('/studies');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('completes a pending back navigation when leaving without saving', () => {
    const backSpy = vi
      .spyOn(window.history, 'back')
      .mockImplementation(() => undefined);
    render(
      <GuestExitGuard
        studyId='s1'
        nextBatch={NEXT_BATCH}
        deadline={Date.now() + 60_000}
        enabled
      />
    );
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Leave without saving' })
    );

    expect(backSpy).toHaveBeenCalledTimes(1);
  });
});
