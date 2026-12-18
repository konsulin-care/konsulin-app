import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('@/components/app-bar', async () => {
  const { useNavTitle } = await import('@/components/app-bar/nav-title');
  return {
    AppBar: ({
      title,
      subtitle,
      parents
    }: {
      title?: string;
      subtitle?: string;
      parents?: unknown[];
    }) => (
      <header
        data-testid='app-bar'
        data-title={title}
        data-subtitle={subtitle ?? ''}
        data-parents={JSON.stringify(parents ?? [])}
      />
    ),
    PageHeading: ({ children }: { children: ReactNode }) => <h1>{children}</h1>,
    useNavTitle
  };
});

vi.mock('@/context/auth/authContext', () => ({
  useAuth: vi.fn()
}));

vi.mock('@/services/hooks/useAppointments', () => ({
  useAppointments: vi.fn()
}));

vi.mock('@/components/shared/hooks/useScheduleFilter', () => ({
  useScheduleFilter: vi.fn()
}));

vi.mock('@/hooks/useDebounce', () => ({
  useDebounce: (value: string) => value
}));

vi.mock('@/components/shared/schedule-page-shell', () => ({
  default: () => null
}));

vi.mock('@/components/schedule/session-card', () => ({
  default: () => null
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => ({
    get: (): string | null => null
  })
}));

import { useScheduleFilter } from '@/components/shared/hooks/useScheduleFilter';
import { useAuth } from '@/context/auth/authContext';
import { useAppointments } from '@/services/hooks/useAppointments';
import PractitionerSchedule from '../practitioner-schedule';

describe('PractitionerSchedule header', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAuth).mockReturnValue({
      state: {
        isAuthenticated: true,
        userInfo: { role_name: 'Practitioner' }
      }
    } as unknown as ReturnType<typeof useAuth>);
    vi.mocked(useAppointments).mockReturnValue({
      data: undefined,
      isLoading: false,
      fetchNextPage: vi.fn(),
      hasNextPage: false,
      isFetchingNextPage: false
    } as unknown as ReturnType<typeof useAppointments>);
    vi.mocked(useScheduleFilter).mockReturnValue({
      upcoming: [{ appointmentId: 'u1' }],
      past: [{ appointmentId: 'p1' }, { appointmentId: 'p2' }]
    } as unknown as ReturnType<typeof useScheduleFilter>);
  });

  it('renders the title as a PageHeading and passes no title to the app bar', () => {
    render(<PractitionerSchedule fhirId='practitioner-1' />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'View Schedule' })
    ).toBeInTheDocument();
    const bar = screen.getByTestId('app-bar');
    expect(bar).not.toHaveAttribute('data-title');
    expect(bar).toHaveAttribute('data-subtitle', '1 upcoming · 2 past');
    expect(bar).toHaveAttribute('data-parents', '[]');
  });
});
