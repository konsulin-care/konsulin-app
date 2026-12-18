import type { ReactElement, ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  const base = createUseTranslationsMock();
  return {
    useTranslations: (namespace?: string) => {
      const t = base(namespace);
      return (key: string, values?: Record<string, string | number>) =>
        key === 'subtitle_records'
          ? `${values?.count ?? 0} records`
          : t(key, values);
    }
  };
});

import { render, screen } from '@testing-library/react';

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: ReactElement; href: string }) => (
    <a href={href}>{children}</a>
  )
}));

vi.mock('@/components/shared/record-card', () => ({
  default: ({ record }: { record: { type: string } }) => (
    <div data-testid='record-card'>{record.type}</div>
  )
}));

vi.mock('@/hooks/useInfiniteScroll', () => ({
  useInfiniteScroll: vi.fn(() => ({ current: null }))
}));

vi.mock('@/context/auth/authContext', () => ({
  useAuth: vi.fn()
}));

vi.mock('@/hooks/usePatientRecords', () => ({
  usePatientRecords: vi.fn()
}));

vi.mock('@/hooks/usePractitionerRecords', () => ({
  usePractitionerRecords: vi.fn()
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

import { useAuth } from '@/context/auth/authContext';
import { usePatientRecords } from '@/hooks/usePatientRecords';
import { usePractitionerRecords } from '@/hooks/usePractitionerRecords';
import type { IRecord } from '@/types/record';
import RecordTimeline from '../record-timeline';

function makeRecord(overrides: Partial<IRecord> = {}): IRecord {
  return {
    type: 'Observation',
    resourceType: 'Observation',
    id: 'obs-1',
    title: 'Test',
    result: 'test',
    lastUpdated: '2024-06-01T00:00:00Z',
    ...overrides
  };
}

describe('RecordTimeline', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(usePatientRecords).mockReturnValue({
      records: [] as IRecord[],
      fetchNextPage: vi.fn(),
      hasNextPage: false,
      isFetchingNextPage: false,
      isLoading: false,
      titlesLoading: false,
      error: null
    });

    vi.mocked(usePractitionerRecords).mockReturnValue({
      records: [] as IRecord[],
      fetchNextPage: vi.fn(),
      hasNextPage: false,
      isFetchingNextPage: false,
      isLoading: false,
      titlesLoading: false,
      error: null
    });
  });

  it('calls usePatientRecords when user role is Patient', () => {
    vi.mocked(useAuth).mockReturnValue({
      state: { isAuthenticated: true, userInfo: { role_name: 'Patient' } },
      isLoading: false,
      dispatch: vi.fn()
    });

    render(<RecordTimeline patientId='pat-1' />);

    expect(usePatientRecords).toHaveBeenCalledWith(
      'pat-1',
      undefined,
      undefined
    );
    expect(usePractitionerRecords).toHaveBeenCalledWith(
      null,
      undefined,
      undefined
    );
  });

  it('calls usePractitionerRecords when user role is Practitioner', () => {
    vi.mocked(useAuth).mockReturnValue({
      state: {
        isAuthenticated: true,
        userInfo: { role_name: 'Practitioner' }
      },
      isLoading: false,
      dispatch: vi.fn()
    });

    render(<RecordTimeline patientId='pat-1' />);

    expect(usePractitionerRecords).toHaveBeenCalledWith(
      'pat-1',
      undefined,
      undefined
    );
    expect(usePatientRecords).toHaveBeenCalledWith(null, undefined, undefined);
  });

  it('shows loading skeleton when isLoading is true', () => {
    vi.mocked(useAuth).mockReturnValue({
      state: { isAuthenticated: true, userInfo: { role_name: 'Patient' } },
      isLoading: false,
      dispatch: vi.fn()
    });

    vi.mocked(usePatientRecords).mockReturnValue({
      records: [],
      fetchNextPage: vi.fn(),
      hasNextPage: false,
      isFetchingNextPage: false,
      isLoading: true,
      titlesLoading: false,
      error: null
    });

    render(<RecordTimeline patientId='pat-1' />);
    const skeleton = screen.getByTestId('timeline-skeleton');
    expect(skeleton).toBeInTheDocument();
    expect(screen.getByTestId('app-bar')).toHaveAttribute('data-subtitle', '');
  });

  it('shows empty state when no records', () => {
    vi.mocked(useAuth).mockReturnValue({
      state: { isAuthenticated: true, userInfo: { role_name: 'Patient' } },
      isLoading: false,
      dispatch: vi.fn()
    });

    render(<RecordTimeline patientId='pat-1' />);

    expect(screen.getByText(/no records/i)).toBeInTheDocument();
    expect(screen.getByTestId('app-bar')).toHaveAttribute(
      'data-subtitle',
      '0 records'
    );
  });

  it('renders records from the hook', () => {
    vi.mocked(useAuth).mockReturnValue({
      state: { isAuthenticated: true, userInfo: { role_name: 'Patient' } },
      isLoading: false,
      dispatch: vi.fn()
    });

    vi.mocked(usePatientRecords).mockReturnValue({
      records: [
        makeRecord({ id: 'obs-1', type: 'PatientNote' }),
        makeRecord({ id: 'qr-1', type: 'QuestionnaireResponse' })
      ],
      fetchNextPage: vi.fn(),
      hasNextPage: false,
      isFetchingNextPage: false,
      isLoading: false,
      titlesLoading: false,
      error: null
    });

    render(<RecordTimeline patientId='pat-1' />);

    const cards = screen.getAllByTestId('record-card');
    expect(cards).toHaveLength(2);
  });

  it('renders the records title as a PageHeading and passes only subtitle and parents to AppBar', () => {
    vi.mocked(useAuth).mockReturnValue({
      state: { isAuthenticated: true, userInfo: { role_name: 'Patient' } },
      isLoading: false,
      dispatch: vi.fn()
    });

    vi.mocked(usePatientRecords).mockReturnValue({
      records: [
        makeRecord({ id: 'obs-1', type: 'PatientNote' }),
        makeRecord({ id: 'qr-1', type: 'QuestionnaireResponse' })
      ],
      fetchNextPage: vi.fn(),
      hasNextPage: false,
      isFetchingNextPage: false,
      isLoading: false,
      titlesLoading: false,
      error: null
    });

    render(<RecordTimeline patientId='pat-1' />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Personal Health Records' })
    ).toBeInTheDocument();
    const bar = screen.getByTestId('app-bar');
    expect(bar).not.toHaveAttribute('data-title');
    expect(bar).toHaveAttribute('data-subtitle', '2 records');
  });

  it('renders search input and filter button in the toolbar', () => {
    vi.mocked(useAuth).mockReturnValue({
      state: { isAuthenticated: true, userInfo: { role_name: 'Patient' } },
      isLoading: false,
      dispatch: vi.fn()
    });

    vi.mocked(usePatientRecords).mockReturnValue({
      records: [
        makeRecord({ id: 'obs-1', type: 'PatientNote' }),
        makeRecord({ id: 'qr-1', type: 'QuestionnaireResponse' })
      ],
      fetchNextPage: vi.fn(),
      hasNextPage: false,
      isFetchingNextPage: false,
      isLoading: false,
      titlesLoading: false,
      error: null
    });

    render(<RecordTimeline patientId='pat-1' />);

    expect(screen.getByPlaceholderText('Search records')).toBeInTheDocument();
    // Filter button is the only button in the record toolbar
    const filterButton = screen.getByRole('button');
    expect(filterButton).toBeInTheDocument();
  });

  it('renders all records by default when no filters are active', () => {
    vi.mocked(useAuth).mockReturnValue({
      state: { isAuthenticated: true, userInfo: { role_name: 'Patient' } },
      isLoading: false,
      dispatch: vi.fn()
    });

    vi.mocked(usePatientRecords).mockReturnValue({
      records: [
        makeRecord({ id: 'obs-1', type: 'PatientNote' }),
        makeRecord({ id: 'qr-1', type: 'QuestionnaireResponse' })
      ],
      fetchNextPage: vi.fn(),
      hasNextPage: false,
      isFetchingNextPage: false,
      isLoading: false,
      titlesLoading: false,
      error: null
    });

    render(<RecordTimeline patientId='pat-1' />);

    const cards = screen.getAllByTestId('record-card');
    expect(cards).toHaveLength(2);
  });

  it('wraps content in a padded container below the app bar', () => {
    vi.mocked(useAuth).mockReturnValue({
      state: { isAuthenticated: true, userInfo: { role_name: 'Patient' } },
      isLoading: false,
      dispatch: vi.fn()
    });

    vi.mocked(usePatientRecords).mockReturnValue({
      records: [makeRecord({ id: 'obs-1', type: 'Observation' })],
      fetchNextPage: vi.fn(),
      hasNextPage: false,
      isFetchingNextPage: false,
      isLoading: false,
      titlesLoading: false,
      error: null
    });

    render(<RecordTimeline patientId='pat-1' />);

    const searchInput = screen.getByPlaceholderText('Search records');
    expect(searchInput.closest('.w-full.p-4')).toBeInTheDocument();
  });
});
