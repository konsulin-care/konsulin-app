import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator
} from '@/components/ui/breadcrumb';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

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

describe('Breadcrumb', () => {
  it('renders a labelled nav wrapping an ordered list of links', () => {
    render(
      <Breadcrumb label='Breadcrumb'>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink href='/home'>Home</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink href='/records'>Records</BreadcrumbLink>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    );

    const nav = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(nav).toBeInTheDocument();
    const list = screen.getByRole('list');
    expect(nav).toContainElement(list);

    const home = screen.getByRole('link', { name: 'Home' });
    expect(home).toHaveAttribute('href', '/home');
    const records = screen.getByRole('link', { name: 'Records' });
    expect(records).toHaveAttribute('href', '/records');
  });

  it('renders separator as an aria-hidden presentation list item', () => {
    render(
      <BreadcrumbSeparator data-testid='separator'>
        <span />
      </BreadcrumbSeparator>
    );

    const separator = screen.getByTestId('separator');
    expect(separator.tagName).toBe('LI');
    expect(separator).toHaveAttribute('role', 'presentation');
    expect(separator).toHaveAttribute('aria-hidden', 'true');
  });

  it('opens a dropdown listing hidden items when ellipsis is clicked', async () => {
    const user = userEvent.setup();
    render(
      <BreadcrumbEllipsis
        label='Show more breadcrumbs'
        items={[
          { label: 'Middle One', href: '/middle-one' },
          { label: 'Middle Two', href: '/middle-two' }
        ]}
      />
    );

    const trigger = screen.getByRole('button', {
      name: 'Show more breadcrumbs'
    });
    expect(trigger).toBeInTheDocument();

    await user.click(trigger);

    const first = await screen.findByRole('menuitem', { name: 'Middle One' });
    expect(first).toHaveAttribute('href', '/middle-one');
    const second = screen.getByRole('menuitem', { name: 'Middle Two' });
    expect(second).toHaveAttribute('href', '/middle-two');
  });
});
