import { render, screen } from '@testing-library/react';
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
    title: string;
    subtitle?: string;
    parents?: readonly { label?: string; href: string }[];
  }) => (
    <header
      data-testid='app-bar'
      data-title={title}
      data-subtitle={subtitle ?? ''}
      data-parents={JSON.stringify(parents ?? [])}
    />
  )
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

  it('titles the app bar with the SOAP report title for category 3', () => {
    render(<EditRecordDetail />);
    const header = screen.getByTestId('app-bar');
    expect(header.dataset.title).toBe('SOAP report');
    expect(JSON.parse(header.dataset.parents ?? '[]')).toEqual(RECORDS_PARENT);
  });

  it('titles the app bar with the journaling title for category 4', () => {
    searchParamsRef.current = new URLSearchParams('id=rec-1&category=4');
    render(<EditRecordDetail />);
    const header = screen.getByTestId('app-bar');
    expect(header.dataset.title).toBe('Journaling');
    expect(JSON.parse(header.dataset.parents ?? '[]')).toEqual(RECORDS_PARENT);
  });

  it('uses the generic edit record title for other valid categories', () => {
    searchParamsRef.current = new URLSearchParams('id=rec-1&category=1');
    render(<EditRecordDetail />);
    const header = screen.getByTestId('app-bar');
    expect(header.dataset.title).toBe('Edit record');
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
