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
    PageHeading: ({ children }: { children: React.ReactNode }) => (
      <h1>{children}</h1>
    ),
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

vi.mock('@/components/research-quote', () => ({
  ResearchQuote: ({ className }: { className?: string }) => (
    <p data-testid='research-quote' className={className}>
      Research quote
    </p>
  )
}));

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    className
  }: {
    href: string;
    children: React.ReactNode;
    className?: string;
  }) => (
    <a href={href} className={className}>
      {children}
    </a>
  )
}));

import { useScheduleFilter } from '@/components/shared/hooks/useScheduleFilter';
import { useAuth } from '@/context/auth/authContext';
import { useAppointments } from '@/services/hooks/useAppointments';
import PatientSchedule, { AppointmentCard } from '../patient-schedule';

const baseAppointment: MergedAppointment = {
  appointmentId: 'appt-1',
  slotStart: '2026-07-15T10:00:00+07:00',
  slotEnd: '2026-07-15T10:30:00+07:00',
  slotStatus: 'busy-tentative',
  appointmentStatus: 'booked',
  appointmentType: 'Online',
  practitionerId: 'prac-1',
  practitionerName: [{ given: ['John'], family: 'Doe' }],
  practitionerQualification: [],
  practitionerPhoto: [],
  practitionerEmail: 'john@clinic.com'
};

describe('AppointmentCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the Processing pill for pending appointments', () => {
    render(
      <AppointmentCard
        appointment={{ ...baseAppointment, appointmentStatus: 'pending' }}
      />
    );
    const pill = screen.getByText('Processing');
    expect(pill).toBeDefined();
    expect(pill).toHaveClass('bg-muted', 'text-charcoal-700', 'w-fit');
  });

  it('renders the Processing pill for proposed appointments', () => {
    render(
      <AppointmentCard
        appointment={{ ...baseAppointment, appointmentStatus: 'proposed' }}
      />
    );
    expect(screen.getByText('Processing')).toBeDefined();
  });

  it('does not render the Processing pill for booked appointments', () => {
    render(<AppointmentCard appointment={baseAppointment} />);
    expect(screen.queryByText('Processing')).toBeNull();
  });

  it('renders Session fallback when appointment type is missing', () => {
    render(
      <AppointmentCard
        appointment={{ ...baseAppointment, appointmentType: '' }}
      />
    );
    expect(screen.getByText('Session')).toBeDefined();
  });
});

describe('PatientSchedule header', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAuth).mockReturnValue({
      state: {
        isAuthenticated: true,
        userInfo: { role_name: 'Patient' }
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
    render(<PatientSchedule fhirId='patient-1' />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'View Schedule' })
    ).toBeDefined();
    expect(screen.getByTestId('research-quote')).toBeDefined();
    expect(screen.getByTestId('research-quote')).toHaveAttribute(
      'class',
      'px-4'
    );
    const bar = screen.getByTestId('app-bar');
    expect(bar).not.toHaveAttribute('data-title');
    expect(bar).toHaveAttribute('data-subtitle', '1 upcoming · 2 past');
    expect(bar).toHaveAttribute('data-parents', '[]');
  });
});
