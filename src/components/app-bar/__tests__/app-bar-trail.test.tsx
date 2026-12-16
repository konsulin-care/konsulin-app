import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AppBarTrail } from '../app-bar-trail';
import { ParentLink } from '../parent-link';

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
  it('links to the parent href with a back aria-label and label text', () => {
    render(<ParentLink parent={{ label: 'Records', href: '/records' }} />);

    const link = screen.getByRole('link', { name: 'Back to Records' });
    expect(link).toHaveAttribute('href', '/records');
    expect(link).toHaveTextContent('Records');
    expect(link).toHaveClass('md:hidden', 'relative');
  });

  it('renders a skeleton instead of text when the label is undefined', () => {
    render(<ParentLink parent={{ label: undefined, href: '/records' }} />);

    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', '/records');
    expect(link.querySelector('[class*="animate-pulse"]')).not.toBeNull();
  });
});
