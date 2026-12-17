import type { MergedAppointment } from '@/types/appointment';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('@/components/general/avatar', () => ({
  default: () => <div data-testid='mock-avatar' />
}));

vi.mock('@/components/general/empty-state', () => ({
  default: () => <div data-testid='mock-empty-state' />
}));

vi.mock('@/components/icons', () => ({
  LoadingSpinnerIcon: () => <div data-testid='mock-loading-spinner' />
}));

vi.mock('@/components/app-bar', async () => {
  const { useNavTitle } = await import('@/components/app-bar/nav-title');
  return {
    AppBar: ({
      title,
      subtitle,
      parents
    }: {
      title: string;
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
    useNavTitle
  };
});

vi.mock('@/context/auth/authContext', () => ({
  useAuth: vi.fn()
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => ({ get: (): string | null => 'appt-1' })
}));

const mockUseAppointment = vi.fn<
  (id: string) => {
    data: MergedAppointment | null;
    isLoading: boolean;
    isError: boolean;
  }
>();

vi.mock('@/services/hooks/useAppointment', () => ({
  useAppointment: (id: string) => mockUseAppointment(id)
}));

import { useAuth } from '@/context/auth/authContext';
import ScheduleDetail from '../schedule-detail';

const pendingAppointment: MergedAppointment = {
  appointmentId: 'appt-1',
  slotStart: '2026-07-15T10:00:00+07:00',
  slotEnd: '2026-07-15T10:30:00+07:00',
  slotStatus: 'busy-tentative',
  appointmentStatus: 'pending',
  appointmentType: 'Online',
  practitionerId: 'prac-1',
  practitionerName: [{ given: ['John'], family: 'Doe' }],
  practitionerQualification: [],
  practitionerPhoto: [],
  practitionerEmail: 'john@clinic.com'
};

function renderDetail(data: MergedAppointment | null) {
  mockUseAppointment.mockReturnValue({
    data,
    isLoading: false,
    isError: false
  });
  render(<ScheduleDetail />);
}

describe('ScheduleDetail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAuth).mockReturnValue({
      state: {
        isAuthenticated: true,
        userInfo: { role_name: 'Patient' }
      }
    } as unknown as ReturnType<typeof useAuth>);
  });

  it('titles the app bar with the counterpart name and subtitles it with the appointment date and time', () => {
    renderDetail(pendingAppointment);
    const bar = screen.getByTestId('app-bar');
    expect(bar).toHaveAttribute('data-title', 'John Doe');
    expect(bar).toHaveAttribute('data-subtitle', '15/07/2026, 03:00');
  });

  it('sets a single parent linking to /schedule with the sidebar schedule label', () => {
    renderDetail(pendingAppointment);
    const bar = screen.getByTestId('app-bar');
    expect(bar).toHaveAttribute(
      'data-parents',
      JSON.stringify([{ label: 'View Schedule', href: '/schedule' }])
    );
  });

  it('renders the Processing pill for pending appointments', () => {
    renderDetail(pendingAppointment);
    expect(screen.getByText('Processing')).toBeDefined();
  });

  it('renders the Processing pill for proposed appointments', () => {
    renderDetail({ ...pendingAppointment, appointmentStatus: 'proposed' });
    expect(screen.getByText('Processing')).toBeDefined();
  });

  it('does not render the Processing pill for booked appointments', () => {
    renderDetail({ ...pendingAppointment, appointmentStatus: 'booked' });
    expect(screen.queryByText('Processing')).toBeNull();
  });

  it('renders Session fallback when appointment type is missing', () => {
    renderDetail({ ...pendingAppointment, appointmentType: '' });
    expect(screen.getByText('Session')).toBeDefined();
  });
});
