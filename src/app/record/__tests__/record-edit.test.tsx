import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('@/components/app-bar', () => ({
  AppBar: ({
    title,
    subtitle,
    parents
  }: {
    title?: string;
    subtitle?: string;
    parents?: readonly { label?: string; href: string }[];
  }) => (
    <header
      data-testid='app-bar'
      data-title={title}
      data-subtitle={subtitle ?? ''}
      data-parents={JSON.stringify(parents ?? [])}
    />
  ),
  PageHeading: ({ children }: { children: ReactNode }) => <h1>{children}</h1>
}));

vi.mock('@/components/journal/edit', () => ({
  default: () => <div data-testid='mock-edit-journal'>EditJournal</div>
}));

vi.mock('@/app/not-found', () => ({
  default: () => <div data-testid='mock-notfound'>Not Found</div>
}));

import RecordEdit from '../record-edit';

describe('RecordEdit', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders edit journal for Observation resource type', () => {
    render(<RecordEdit resourceType='Observation' resourceId='obs-123' />);
    expect(screen.getByTestId('mock-edit-journal')).toBeInTheDocument();
  });

  it('renders Notfound for unknown resource type', () => {
    render(<RecordEdit resourceType='Condition' resourceId='cond-1' />);
    expect(screen.getByTestId('mock-notfound')).toBeInTheDocument();
  });

  it('renders Notfound when resourceId is empty', () => {
    render(<RecordEdit resourceType='Observation' resourceId='' />);
    expect(screen.getByTestId('mock-notfound')).toBeInTheDocument();
  });

  it('renders Notfound when resourceType is empty', () => {
    render(<RecordEdit resourceType='' resourceId='obs-123' />);
    expect(screen.getByTestId('mock-notfound')).toBeInTheDocument();
  });

  it('renders the edit title as a PageHeading and passes only parents to AppBar', () => {
    render(<RecordEdit resourceType='Observation' resourceId='obs-123' />);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Edit record' })
    ).toBeInTheDocument();
    const header = screen.getByTestId('app-bar');
    expect(header).not.toHaveAttribute('data-title');
  });

  it('links parents to Records then Record detail view', () => {
    render(<RecordEdit resourceType='Observation' resourceId='obs-123' />);
    const header = screen.getByTestId('app-bar');
    expect(JSON.parse(header.dataset.parents ?? '[]')).toEqual([
      { label: 'Personal Health Records', href: '/record' },
      {
        label: 'Record detail',
        href: '/record?view=Observation/obs-123'
      }
    ]);
  });
});
