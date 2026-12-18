import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HomeContent from '../home-content';
import HomeHeader from '../home-header';

let pathname = '/';
let authState: {
  isAuthenticated: boolean;
  userInfo: { fullname?: string; email?: string; role_name?: string };
} = { isAuthenticated: false, userInfo: {} };

vi.mock('next/navigation', () => ({
  usePathname: () => pathname
}));

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  const pageHeader = await import('@/messages/en/page-header.json');
  const base = createUseTranslationsMock();

  /**
   * Resolves a dotted message path to its raw value for quote pool lookups.
   *
   * @param key - Dotted key inside the page-header namespace.
   * @returns The raw value, or undefined when the path misses.
   */
  const resolveRaw = (key: string): unknown =>
    key.split('.').reduce<unknown>((node, part) => {
      if (node === null || typeof node !== 'object') return undefined;
      const record = node as Record<string, unknown>;
      return Object.hasOwn(record, part) ? record[part] : undefined;
    }, pageHeader.default);

  return {
    useTranslations: (namespace?: string) => {
      const t = base(namespace);
      return Object.assign(t, { raw: resolveRaw });
    }
  };
});

vi.mock('@/context/auth/authContext', () => ({
  useAuth: () => ({ state: authState })
}));

vi.mock('@/components/app-bar', async () => {
  const { useNavTitle } = await import('@/components/app-bar/nav-title');
  return {
    AppBar: ({
      title,
      subtitle,
      parents,
      showBack
    }: {
      title?: string;
      subtitle?: string;
      parents?: unknown[];
      showBack?: boolean;
    }) => (
      <header
        data-testid='app-bar'
        data-title={title}
        data-subtitle={subtitle ?? ''}
        data-parents={JSON.stringify(parents ?? [])}
        data-show-back={showBack === undefined ? '' : String(showBack)}
      />
    ),
    PageHeading: ({ children }: { children: ReactNode }) => <h1>{children}</h1>,
    useNavTitle
  };
});

vi.mock('@/app/home-content-guest', () => ({
  default: () => <div data-testid='guest-content' />
}));
vi.mock('@/app/home-content-patient', () => ({
  default: () => <div data-testid='patient-content' />
}));
vi.mock('@/app/practitioner-dashboard', () => ({
  default: () => <div data-testid='practitioner-content' />
}));
vi.mock('@/app/home-content-admin', () => ({
  default: () => <div data-testid='admin-content' />
}));
vi.mock('@/app/researcher-dashboard', () => ({
  default: () => <div data-testid='researcher-content' />
}));

/**
 * Stubs window.matchMedia with a fixed matches value.
 *
 * @param wide - Whether the md-and-up media query matches.
 */
function setWideViewport(wide: boolean): void {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: wide,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn()
    }))
  );
}

describe('HomeHeader', () => {
  beforeEach(() => {
    pathname = '/';
    authState = { isAuthenticated: false, userInfo: {} };
    setWideViewport(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('draws the quote from the role pool and never the display name', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);

    authState = {
      isAuthenticated: true,
      userInfo: { fullname: 'Budi', role_name: 'Researcher' }
    };
    const researcher = render(<HomeHeader />);
    const researcherBar = screen.getByTestId('app-bar');
    expect(researcherBar).toHaveAttribute('data-subtitle', 'Consent first.');
    expect(researcherBar).toHaveAttribute('data-show-back', 'false');
    expect(researcherBar).toHaveAttribute('data-parents', '[]');
    expect(screen.queryByText(/Budi/)).not.toBeInTheDocument();
    researcher.unmount();

    const participants: { roleName?: string; isAuthenticated: boolean }[] = [
      { roleName: 'Patient', isAuthenticated: true },
      { roleName: 'Practitioner', isAuthenticated: true },
      { roleName: 'Clinic Admin', isAuthenticated: true },
      { roleName: 'Guest', isAuthenticated: true },
      { isAuthenticated: false }
    ];
    for (const participant of participants) {
      authState = {
        isAuthenticated: participant.isAuthenticated,
        userInfo: { fullname: 'Budi', role_name: participant.roleName }
      };
      const view = render(<HomeHeader />);
      expect(screen.getByTestId('app-bar')).toHaveAttribute(
        'data-subtitle',
        'Small answers, big map.'
      );
      view.unmount();
    }
  });

  it('adds the long pool from the md breakpoint up', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    setWideViewport(true);

    authState = {
      isAuthenticated: true,
      userInfo: { role_name: 'Researcher' }
    };
    const researcher = render(<HomeHeader />);
    expect(screen.getByTestId('app-bar')).toHaveAttribute(
      'data-subtitle',
      'Every row is a person who showed up.'
    );
    researcher.unmount();

    authState = { isAuthenticated: true, userInfo: { role_name: 'Patient' } };
    render(<HomeHeader />);
    expect(screen.getByTestId('app-bar')).toHaveAttribute(
      'data-subtitle',
      'Every answer is a small favour.'
    );
  });

  it('leaves the server-rendered subtitle empty and re-draws on every mount', () => {
    authState = {
      isAuthenticated: true,
      userInfo: { role_name: 'Researcher' }
    };

    expect(renderToString(<HomeHeader />)).toContain('data-subtitle=""');

    vi.spyOn(Math, 'random').mockReturnValue(0);
    const first = render(<HomeHeader />);
    expect(screen.getByTestId('app-bar')).toHaveAttribute(
      'data-subtitle',
      'Ask better questions.'
    );
    first.unmount();

    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    render(<HomeHeader />);
    expect(screen.getByTestId('app-bar')).toHaveAttribute(
      'data-subtitle',
      'Consent first.'
    );
  });
});

describe('HomeContent heading', () => {
  beforeEach(() => {
    pathname = '/';
    authState = { isAuthenticated: false, userInfo: { role_name: 'Guest' } };
  });

  it('renders a PageHeading h1 with the home label on the home body', () => {
    render(<HomeContent />);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Home' })
    ).toBeInTheDocument();
  });

  it('renders a PageHeading h1 with the dashboard label on the dashboard body', () => {
    pathname = '/dashboard';
    render(<HomeContent />);
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Welcome to Konsulin'
      })
    ).toBeInTheDocument();
  });
});
