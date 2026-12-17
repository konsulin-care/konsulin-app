import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
      parents
    }: {
      title: string;
      subtitle?: string;
      parents?: unknown[];
    }) => (
      <header
        data-testid='app-bar'
        data-title={title}
        data-subtitle={subtitle ?? ''}
        data-parents={JSON.stringify(parents ?? [])}
      />
    ),
    useNavTitle
  };
});

describe('HomeHeader', () => {
  beforeEach(() => {
    pathname = '/';
    authState = { isAuthenticated: false, userInfo: {} };
  });

  it("titles the app bar with the sidebar Home label on '/' and the dashboard label on '/dashboard'", () => {
    pathname = '/';
    const { unmount } = render(<HomeHeader />);
    expect(screen.getByTestId('app-bar')).toHaveAttribute('data-title', 'Home');
    unmount();

    pathname = '/dashboard';
    render(<HomeHeader />);
    expect(screen.getByTestId('app-bar')).toHaveAttribute(
      'data-title',
      'Welcome to Konsulin'
    );
  });

  it("subtitles the app bar with 'Hi, {display name}' for an authenticated user and 'Hi, Guest' for a visitor", () => {
    authState = {
      isAuthenticated: true,
      userInfo: { fullname: 'Budi', role_name: 'Practitioner' }
    };
    const { unmount } = render(<HomeHeader />);
    expect(screen.getByTestId('app-bar')).toHaveAttribute(
      'data-subtitle',
      'Hi, Budi'
    );
    unmount();

    authState = { isAuthenticated: false, userInfo: {} };
    render(<HomeHeader />);
    expect(screen.getByTestId('app-bar')).toHaveAttribute(
      'data-subtitle',
      'Hi, Guest'
    );
  });

  it('renders the app bar without parents so the hub context cards stay enabled', () => {
    render(<HomeHeader />);
    expect(screen.getByTestId('app-bar')).toHaveAttribute('data-parents', '[]');
  });
});
