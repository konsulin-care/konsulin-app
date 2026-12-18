import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
  return { useTranslations: createUseTranslationsMock() };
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

describe('HomeHeader', () => {
  beforeEach(() => {
    pathname = '/';
    authState = { isAuthenticated: false, userInfo: {} };
  });

  it('renders the AppBar with the greeting subtitle only and passes no title', () => {
    pathname = '/';
    authState = {
      isAuthenticated: true,
      userInfo: { fullname: 'Budi', role_name: 'Practitioner' }
    };
    const { unmount } = render(<HomeHeader />);
    const signedInBar = screen.getByTestId('app-bar');
    expect(signedInBar).toHaveAttribute('data-subtitle', 'Hi, Budi');
    expect(signedInBar).not.toHaveAttribute('data-title');
    expect(signedInBar).toHaveAttribute('data-parents', '[]');
    expect(signedInBar).toHaveAttribute('data-show-back', 'false');
    unmount();

    pathname = '/dashboard';
    authState = { isAuthenticated: false, userInfo: {} };
    render(<HomeHeader />);
    const guestBar = screen.getByTestId('app-bar');
    expect(guestBar).toHaveAttribute('data-subtitle', 'Hi, Guest');
    expect(guestBar).not.toHaveAttribute('data-title');
    expect(guestBar).toHaveAttribute('data-parents', '[]');
    expect(guestBar).toHaveAttribute('data-show-back', 'false');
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
