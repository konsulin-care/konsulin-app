import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { searchParamsRef } = vi.hoisted(
  (): { searchParamsRef: { current: URLSearchParams } } => ({
    searchParamsRef: { current: new URLSearchParams() }
  })
);

vi.mock('next/navigation', () => ({
  useSearchParams: () => searchParamsRef.current
}));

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

vi.mock('@/app/assessments/soap/edit-soap', () => ({
  default: () => <div data-testid='mock-edit-soap'>EditSoap</div>
}));

vi.mock('@/components/journal/edit', () => ({
  default: () => <div data-testid='mock-edit-journal'>EditJournal</div>
}));

vi.mock('@/app/not-found', () => ({
  default: () => <div data-testid='mock-notfound'>Not Found</div>
}));

import EditRecordDetail from '../page';

const RECORDS_PARENT = [{ label: 'Personal Health Records', href: '/record' }];

describe('EditRecordDetail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    searchParamsRef.current = new URLSearchParams('id=rec-1&category=3');
  });

  it('headings the page with the SOAP report title for category 3', () => {
    render(<EditRecordDetail />);
    expect(
      screen.getByRole('heading', { level: 1, name: 'SOAP report' })
    ).toBeInTheDocument();
    const header = screen.getByTestId('app-bar');
    expect(header).not.toHaveAttribute('data-title');
    expect(JSON.parse(header.dataset.parents ?? '[]')).toEqual(RECORDS_PARENT);
  });

  it('headings the page with the journaling title for category 4', () => {
    searchParamsRef.current = new URLSearchParams('id=rec-1&category=4');
    render(<EditRecordDetail />);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Journaling' })
    ).toBeInTheDocument();
    const header = screen.getByTestId('app-bar');
    expect(header).not.toHaveAttribute('data-title');
    expect(JSON.parse(header.dataset.parents ?? '[]')).toEqual(RECORDS_PARENT);
  });

  it('uses the generic edit record title for other valid categories', () => {
    searchParamsRef.current = new URLSearchParams('id=rec-1&category=1');
    render(<EditRecordDetail />);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Edit record' })
    ).toBeInTheDocument();
  });

  it('renders the matching edit form for each category', () => {
    const { unmount } = render(<EditRecordDetail />);
    expect(screen.getByTestId('mock-edit-soap')).toBeInTheDocument();
    unmount();

    searchParamsRef.current = new URLSearchParams('id=rec-1&category=4');
    render(<EditRecordDetail />);
    expect(screen.getByTestId('mock-edit-journal')).toBeInTheDocument();
  });

  it('renders Notfound for an invalid category', () => {
    searchParamsRef.current = new URLSearchParams('id=rec-1&category=9');
    render(<EditRecordDetail />);
    expect(screen.getByTestId('mock-notfound')).toBeInTheDocument();
  });
});
