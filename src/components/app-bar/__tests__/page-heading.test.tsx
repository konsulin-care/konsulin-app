import { Skeleton } from '@/components/ui/skeleton';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  PageHeading,
  PageHeadingProvider,
  usePageHeading
} from '../page-heading';

function StudentTitleProbe() {
  const title = usePageHeading();
  return <output data-testid='published-title'>{title}</output>;
}

describe('PageHeading', () => {
  it('renders one h1 with standard heading classes', () => {
    render(<PageHeading>Dashboard</PageHeading>);

    const headings = screen.getAllByRole('heading');
    expect(headings).toHaveLength(1);
    expect(headings[0].tagName).toBe('H1');
    expect(headings[0]).toHaveTextContent('Dashboard');
    expect(headings[0]).toHaveClass(
      'text-page-title',
      'md:text-page-title-lg',
      'text-balance'
    );
    expect(headings[0]).not.toHaveClass(
      'text-lg',
      'font-semibold',
      'tracking-tight',
      'md:text-xl',
      'text-2xl',
      'font-extrabold',
      'md:text-3xl'
    );
  });

  it('publishes its rendered text to PageHeadingProvider', () => {
    render(
      <PageHeadingProvider>
        <PageHeading>Patient Records</PageHeading>
        <StudentTitleProbe />
      </PageHeadingProvider>
    );

    expect(screen.getByTestId('published-title')).toHaveTextContent(
      'Patient Records'
    );
  });

  it('renders without a provider', () => {
    render(<PageHeading>Standalone</PageHeading>);

    expect(
      screen.getByRole('heading', { name: 'Standalone' })
    ).toBeInTheDocument();
  });

  it('accepts link children and publishes their text', () => {
    render(
      <PageHeadingProvider>
        <PageHeading>
          <a href='/records'>Records</a>
        </PageHeading>
        <StudentTitleProbe />
      </PageHeadingProvider>
    );

    const heading = screen.getByRole('heading', { name: 'Records' });
    expect(heading.querySelector('a')).toHaveAttribute('href', '/records');
    expect(screen.getByTestId('published-title')).toHaveTextContent('Records');
  });

  it('accepts skeleton children', () => {
    render(
      <PageHeadingProvider>
        <PageHeading>
          <Skeleton className='h-6 w-32' />
        </PageHeading>
        <StudentTitleProbe />
      </PageHeadingProvider>
    );

    const heading = screen.getByRole('heading');
    expect(heading.querySelector('.animate-pulse')).toBeInTheDocument();
    expect(screen.getByTestId('published-title')).toHaveTextContent('');
  });
});
