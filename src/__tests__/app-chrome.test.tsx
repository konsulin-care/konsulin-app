import AppChrome from '@/components/app-chrome';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { createElement, useEffect } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/i18n', () => ({
  useTranslations: vi.fn(() => (key: string) => key)
}));

vi.mock('@/context/auth/authContext', () => ({
  useAuth: vi.fn()
}));

vi.mock('@/lib/submission-queue', () => ({
  pendingCount: vi.fn<() => Promise<number>>().mockResolvedValue(0),
  listOwnedSubmissions: vi.fn<() => Promise<unknown[]>>().mockResolvedValue([]),
  replayPendingSubmissions: vi.fn<() => Promise<void>>().mockResolvedValue(),
  listenForSyncReplay: vi.fn(() => vi.fn())
}));

vi.mock('@/lib/submission-replay', () => ({
  registerSubmissionReplayHandlers: vi.fn()
}));

vi.mock('@/lib/pwa-install', () => ({
  canInstall: vi.fn(() => false),
  installPwa: vi.fn(),
  setupInstallPrompt: vi.fn(() => vi.fn())
}));

vi.mock('next/navigation', () => ({
  useRouter: vi.fn(),
  usePathname: vi.fn(),
  useSearchParams: vi.fn()
}));

vi.mock('@/components/app-sidebar', () => ({
  default: ({ className }: { className?: string }) =>
    createElement('nav', {
      'aria-label': 'Main navigation',
      'data-testid': 'app-sidebar',
      className
    })
}));

import { PageHeading, usePageHeading } from '@/components/app-bar';
import { ROUTE_HISTORY_MARKER_KEY } from '@/components/app-bar/use-back-navigation';
import { useAuth } from '@/context/auth/authContext';
import { useFab } from '@/context/fabContext';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

/** Seeds the FAB with an action so the content action bar becomes visible. */
function ActionSeeder() {
  const { dispatch } = useFab();

  useEffect(() => {
    dispatch({
      type: 'SET_ACTION',
      config: { label: 'Save', onAction: vi.fn() }
    });
  }, [dispatch]);

  return <p data-testid='child'>Hello</p>;
}

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

/**
 * Collects tabbable elements in document order.
 *
 * @param root - Element or document to search
 * @returns Tabbable elements (tabIndex is not negative)
 */
function getTabbableElements(root: HTMLElement | Document): HTMLElement[] {
  const selector =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]';
  return Array.from(root.querySelectorAll<HTMLElement>(selector)).filter(
    element => element.tabIndex >= 0
  );
}

describe('AppChrome', () => {
  beforeEach(() => {
    vi.mocked(useAuth).mockReturnValue({
      isLoading: false,
      dispatch: vi.fn(),
      state: {
        isAuthenticated: false,
        userInfo: {}
      }
    });
    vi.mocked(useRouter).mockReturnValue({
      push: vi.fn(),
      replace: vi.fn(),
      prefetch: vi.fn(),
      back: vi.fn(),
      forward: vi.fn(),
      refresh: vi.fn(),
      bfcacheId: '0'
    });
    vi.mocked(usePathname).mockReturnValue('/');
    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams() as unknown as ReturnType<typeof useSearchParams>
    );
  });

  it('renders children inside the layout', () => {
    renderWithProviders(
      <AppChrome>
        <p data-testid='child'>Hello</p>
      </AppChrome>
    );

    expect(screen.getByTestId('child')).toHaveTextContent('Hello');
  });

  it('orders the skip link before the navigation landmark and the main element', () => {
    renderWithProviders(
      <AppChrome>
        <span>test</span>
      </AppChrome>
    );

    const skipLink = screen.getByRole('link', { name: 'skip_to_content' });
    expect(skipLink).toHaveAttribute('href', '#main');

    const tabbables = getTabbableElements(document);
    expect(tabbables[0]).toBe(skipLink);

    const navigation = screen.getByRole('navigation');
    const main = screen.getByRole('main');
    expect(main).toHaveAttribute('id', 'main');
    expect(main).toHaveAttribute('tabindex', '-1');

    expect(
      skipLink.compareDocumentPosition(navigation) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      navigation.compareDocumentPosition(main) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('renders no navigation on bare routes', () => {
    vi.mocked(usePathname).mockReturnValue('/auth');

    renderWithProviders(
      <AppChrome>
        <span>test</span>
      </AppChrome>
    );

    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
  });

  it('shares one page heading title source between body heading and app bar consumers', () => {
    function HeadingProbe() {
      return <span data-testid='published-title'>{usePageHeading()}</span>;
    }

    renderWithProviders(
      <AppChrome>
        <PageHeading>Patient Records</PageHeading>
        <HeadingProbe />
      </AppChrome>
    );

    expect(screen.getByTestId('published-title')).toHaveTextContent(
      'Patient Records'
    );
  });

  it('records the route history marker on each navigation', () => {
    sessionStorage.clear();
    vi.mocked(usePathname).mockReturnValue('/');

    const { rerender } = renderWithProviders(
      <AppChrome>
        <span>test</span>
      </AppChrome>
    );
    expect(sessionStorage.getItem(ROUTE_HISTORY_MARKER_KEY)).toBeNull();

    vi.mocked(usePathname).mockReturnValue('/records');
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <AppChrome>
          <span>test</span>
        </AppChrome>
      </QueryClientProvider>
    );
    expect(sessionStorage.getItem(ROUTE_HISTORY_MARKER_KEY)).toBe('/');
  });

  it('renders the content action bar inside main after the page content', () => {
    renderWithProviders(
      <AppChrome>
        <ActionSeeder />
      </AppChrome>
    );

    const main = screen.getByRole('main');
    const child = screen.getByTestId('child');
    const bar = within(main).getByRole('region', { name: 'page_actions' });

    expect(bar).toHaveAttribute('data-slot', 'content-action-bar');
    expect(
      child.compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });
});
