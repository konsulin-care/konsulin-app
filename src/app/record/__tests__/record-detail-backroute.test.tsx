import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useSearchParams: vi.fn(() => new URLSearchParams()),
  usePathname: vi.fn(() => '/record'),
  useRouter: vi.fn(() => ({ back: vi.fn(), replace: vi.fn(), push: vi.fn() }))
}));
vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return {
    useTranslations: createUseTranslationsMock(),
    useFormatter: () => ({
      dateTime: (date: Date) => date.toISOString().slice(0, 10)
    })
  };
});
vi.mock('@/hooks/useRecordDetail', () => ({
  useRecordDetail: vi.fn()
}));
vi.mock('@/context/auth/authContext', () => ({
  useAuth: vi.fn()
}));
vi.mock('@/app/not-found', () => ({
  default: () => <div data-testid='mock-notfound'>Not Found</div>
}));
vi.mock('@/app/record/record-soap', () => ({
  default: () => <div data-testid='mock-record-soap' />
}));
vi.mock('@/app/record/record-journal', () => ({
  default: () => <div data-testid='mock-record-journal'>Journal</div>
}));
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
vi.mock('@/context/fabContext', () => ({
  useFab: vi.fn()
}));

import { useAuth } from '@/context/auth/authContext';
import { useFab } from '@/context/fabContext';
import { useRecordDetail } from '@/hooks/useRecordDetail';
import RecordDetail from '../record-detail';

describe('RecordDetail - parents prop', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAuth).mockReturnValue({
      state: {
        isAuthenticated: true,
        userInfo: { fullname: 'John Doe', email: 'john@example.com' }
      },
      isLoading: false
    } as unknown as never);
    vi.mocked(useRecordDetail).mockReturnValue({
      data: {
        resourceType: 'Observation',
        id: 'obs-1',
        code: { coding: [{ system: 'https://loinc.org', code: '51855-5' }] }
      },
      isLoading: false,
      error: null
    } as unknown as never);
    vi.mocked(useFab).mockReturnValue({
      state: { action: null, selection: null, menu: null, panelOpen: false },
      dispatch: vi.fn()
    } as unknown as never);
  });

  it('renders the heading and app bar with parents', () => {
    const parents = [
      { label: 'Personal Health Records', href: '/record?id=pat-2' }
    ];
    render(
      <RecordDetail
        resourceType='Observation'
        resourceId='obs-1'
        parents={parents}
      />
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'Record detail' })
    ).toBeInTheDocument();
    const header = screen.getByTestId('app-bar');
    expect(header.dataset.parents).toBe(JSON.stringify(parents));
    expect(header).not.toHaveAttribute('data-title');
  });

  it('renders the app bar with empty parents when not provided', () => {
    render(<RecordDetail resourceType='Observation' resourceId='obs-1' />);

    const header = screen.getByTestId('app-bar');
    expect(header.dataset.parents).toBe('[]');
  });
});
