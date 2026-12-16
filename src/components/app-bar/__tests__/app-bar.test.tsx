import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AppBar } from '../app-bar';

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    ...props
  }: {
    children: React.ReactNode;
    href: string;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  )
}));

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('@/context/auth/authContext', () => ({
  useAuth: () => ({
    isLoading: false,
    state: { isAuthenticated: false, userInfo: {} }
  })
}));

vi.mock('@/components/page-header-sections', () => ({
  AuthArea: () => <div data-testid='auth-area' />
}));

vi.mock('@/components/page-context-cards', () => ({
  PageContextCards: () => <div data-testid='page-context-cards' />
}));

describe('AppBar', () => {
  it('renders a sticky header whose only heading is the title h1 with subtitle', () => {
    render(<AppBar title='Dashboard' subtitle='Welcome back' />);

    const header = screen.getByRole('banner');
    expect(header).toHaveClass(
      'sticky',
      'top-0',
      'z-20',
      'bg-background',
      'px-4',
      'border-b',
      'border-transparent'
    );

    const headings = screen.getAllByRole('heading');
    expect(headings).toHaveLength(1);
    expect(headings[0].tagName).toBe('H1');
    expect(headings[0]).toHaveTextContent('Dashboard');
    expect(screen.getByText('Welcome back')).toBeInTheDocument();
  });

  it('renders the breadcrumb trail and last-parent link with parents marker', () => {
    render(
      <AppBar
        title='Detail'
        parents={[
          { label: 'Home', href: '/' },
          { label: 'Records', href: '/records' }
        ]}
      />
    );

    const header = screen.getByRole('banner');
    expect(header).toHaveAttribute('data-app-bar-parents');

    const nav = screen.getByRole('navigation', { name: 'Breadcrumb' });
    const links = within(nav).getAllByRole('link');
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveTextContent('Home');
    expect(links[1]).toHaveTextContent('Records');

    const parentLink = screen.getByRole('link', { name: 'Back to Records' });
    expect(parentLink).toHaveAttribute('href', '/records');
  });

  it('renders no trail, parent marker or back control without parents', () => {
    render(<AppBar title='Dashboard' />);

    const header = screen.getByRole('banner');
    expect(header).not.toHaveAttribute('data-app-bar-parents');
    expect(
      screen.queryByRole('navigation', { name: 'Breadcrumb' })
    ).not.toBeInTheDocument();
    expect(header.querySelectorAll('a')).toHaveLength(0);
  });

  it('renders PageContextCards after the header when there are no parents', () => {
    render(<AppBar title='Dashboard' />);

    const header = screen.getByRole('banner');
    const cards = screen.getByTestId('page-context-cards');
    expect(cards).toBeInTheDocument();
    expect(header.contains(cards)).toBe(false);
  });

  it('omits PageContextCards when parents are given', () => {
    render(<AppBar title='Detail' parents={[{ label: 'Home', href: '/' }]} />);

    expect(screen.queryByTestId('page-context-cards')).not.toBeInTheDocument();
  });
});
