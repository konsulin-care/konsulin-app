import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppBarTrail } from '../app-bar-trail';
import { BackControl, ParentLink } from '../parent-link';

const mockBack = vi.fn();

vi.mock('next/navigation', () => ({
  usePathname: () => '/records/42',
  useRouter: () => ({ back: mockBack })
}));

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

describe('AppBarTrail', () => {
  it('renders every parent in order inside a labelled nav', () => {
    render(
      <AppBarTrail
        parents={[
          { label: 'Home', href: '/' },
          { label: 'Records', href: '/records' }
        ]}
      />
    );

    const nav = screen.getByRole('navigation', { name: 'Breadcrumb' });
    const links = within(nav).getAllByRole('link');
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveTextContent('Home');
    expect(links[0]).toHaveAttribute('href', '/');
    expect(links[1]).toHaveTextContent('Records');
    expect(links[1]).toHaveAttribute('href', '/records');
    expect(links[1]).toHaveAttribute('title', 'Records');
  });

  it('renders collapsed and full lists with three or more parents', async () => {
    const user = userEvent.setup();
    render(
      <AppBarTrail
        parents={[
          { label: 'Home', href: '/' },
          { label: 'Clinics', href: '/clinics' },
          { label: 'Clinic A', href: '/clinics/a' },
          { label: 'Practitioners', href: '/clinics/a/practitioners' }
        ]}
      />
    );

    const navs = screen.getAllByRole('navigation', { name: 'Breadcrumb' });
    expect(navs).toHaveLength(2);

    const collapsed = navs[0];
    expect(collapsed).toHaveClass('md:flex', 'lg:hidden');
    expect(
      within(collapsed).getByRole('link', { name: 'Home' })
    ).toHaveAttribute('href', '/');
    expect(
      within(collapsed).getByRole('link', { name: 'Practitioners' })
    ).toHaveAttribute('href', '/clinics/a/practitioners');
    const full = navs[1];
    expect(full).toHaveClass('hidden', 'lg:flex');
    expect(within(full).getAllByRole('link')).toHaveLength(4);

    const ellipsis = within(collapsed).getByRole('button', {
      name: 'Show full path'
    });
    await user.click(ellipsis);
    expect(
      await screen.findByRole('menuitem', { name: 'Clinics' })
    ).toHaveAttribute('href', '/clinics');
    expect(screen.getByRole('menuitem', { name: 'Clinic A' })).toHaveAttribute(
      'href',
      '/clinics/a'
    );
  });

  it('renders a skeleton for an undefined crumb label', () => {
    render(
      <AppBarTrail
        parents={[
          { label: undefined, href: '/' },
          { label: 'Records', href: '/records' }
        ]}
      />
    );

    const nav = screen.getByRole('navigation', { name: 'Breadcrumb' });
    const first = within(nav).getAllByRole('link')[0];
    expect(first).not.toHaveTextContent('Home');
    expect(first.querySelector('[class*="animate-pulse"]')).not.toBeNull();
  });
});

describe('ParentLink', () => {
  beforeEach(() => {
    sessionStorage.clear();
    mockBack.mockClear();
  });

  it('links up to the last parent on a cold entry with a 44px hit area', () => {
    render(
      <ParentLink
        parents={[
          { label: 'Home', href: '/' },
          { label: 'Records', href: '/records' }
        ]}
      />
    );

    const link = screen.getByRole('link', { name: 'Back to Records' });
    expect(link).toHaveAttribute('href', '/records');
    expect(link).toHaveClass('md:hidden', 'size-11');
    expect(link.querySelector('svg')).not.toBeNull();
  });

  it('renders the single parent prop as an up link', () => {
    render(<ParentLink parent={{ label: 'Records', href: '/records' }} />);

    const link = screen.getByRole('link', { name: 'Back to Records' });
    expect(link).toHaveAttribute('href', '/records');
  });

  it('links up to / when there are no parents on a cold entry', () => {
    render(<ParentLink />);

    const link = screen.getByRole('link', { name: 'Go back' });
    expect(link).toHaveAttribute('href', '/');
    expect(link).toHaveClass('md:hidden', 'size-11');
  });

  it('pops in-app history when a previous route marker exists', async () => {
    const user = userEvent.setup();
    sessionStorage.setItem('konsulin_route_history_marker', '/records');
    render(<BackControl parents={[{ label: 'Records', href: '/records' }]} />);

    const button = screen.getByRole('button', { name: 'Go back' });
    expect(button).toHaveClass('md:hidden', 'size-11');
    await user.click(button);
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it('renders an up link instead of a history button when backBehavior is up', () => {
    sessionStorage.setItem('konsulin_route_history_marker', '/assessments');
    render(
      <BackControl
        parents={[{ label: 'Study', href: '/study?id=research' }]}
        backBehavior='up'
      />
    );

    const link = screen.getByRole('link', { name: 'Back to Study' });
    expect(link).toHaveAttribute('href', '/study?id=research');
    expect(
      screen.queryByRole('button', { name: 'Go back' })
    ).not.toBeInTheDocument();
  });
});
