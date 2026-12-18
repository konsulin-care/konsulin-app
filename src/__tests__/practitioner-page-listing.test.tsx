/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-call, @next/next/no-img-element, jsx-a11y/alt-text, max-lines */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Hoisted mocks
vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('next/navigation', () => ({
  useRouter: vi.fn().mockReturnValue({ push: vi.fn() }),
  useSearchParams: vi.fn(),
  usePathname: vi.fn().mockReturnValue('/practitioner')
}));

vi.mock('@/context/auth/authContext', () => ({
  useAuth: vi.fn()
}));

vi.mock('@/hooks/useUpcomingEvents', () => ({
  useUpcomingEvents: vi
    .fn()
    .mockReturnValue({ appointmentData: null, sessionData: null })
}));

vi.mock('@/context/booking/bookingContext', () => ({
  useBooking: vi.fn().mockReturnValue({
    state: { isBookingSubmitted: false },
    dispatch: vi.fn()
  })
}));

vi.mock('@/lib/indexeddb', () => ({
  STORES: { uiPreferences: 'ui_preferences' },
  dbGet: vi.fn(),
  dbSet: vi.fn().mockResolvedValue(null)
}));

vi.mock('@/services/api', () => ({
  getAPI: vi.fn()
}));

vi.mock('@/services/clinic-practitioners', () => ({
  usePractitionerListing: vi.fn(),
  useDetailPractitioner: vi.fn().mockReturnValue({
    newData: undefined,
    isLoading: false,
    isError: true,
    isFetching: false
  }),
  useOrganizationLocations: vi.fn().mockReturnValue({
    locations: [],
    isLoading: false,
    isError: false,
    isFetching: false
  })
}));

vi.mock('@/services/clinicians', () => ({
  useGetPractitionerRoleWorkingLocations: vi.fn().mockReturnValue({
    data: undefined,
    isLoading: false,
    isError: false,
    refetch: vi.fn()
  })
}));

vi.mock('@/components/general/avatar', () => ({
  default: (props: any) => <div data-testid='mock-avatar'>{props.initials}</div>
}));

vi.mock('@/components/general/empty-state', () => ({
  default: ({ title, subtitle }: any) => (
    <div data-testid='mock-empty-state'>
      <div>{title}</div>
      <div>{subtitle}</div>
    </div>
  )
}));

vi.mock('@/components/icons', () => ({
  LoadingSpinnerIcon: (props: any) => (
    <svg data-testid='mock-loading-spinner' {...props} />
  )
}));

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
    PageHeading: ({ children }: { children: React.ReactNode }) => (
      <h1>{children}</h1>
    ),
    useNavTitle
  };
});

vi.mock('@/components/practitioner/practitioner-card', () => ({
  PractitionerCard: ({ practitionerName, practitionerRoleId }: any) => (
    <div data-testid='mock-practitioner-card' data-role-id={practitionerRoleId}>
      {practitionerName}
    </div>
  )
}));

vi.mock('@/components/ui/badge', () => ({
  Badge: ({ children }: any) => <span data-testid='mock-badge'>{children}</span>
}));

vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled }: any) => (
    <button data-testid='mock-button' onClick={onClick} disabled={disabled}>
      {children}
    </button>
  )
}));

vi.mock('@/components/ui/input-with-icon', () => ({
  InputWithIcon: ({ value, onChange, placeholder, startIcon }: any) => (
    <div data-testid='mock-input-with-icon'>
      {startIcon}
      <input
        data-testid='mock-search-input'
        value={value}
        onChange={onChange}
        placeholder={placeholder}
      />
    </div>
  )
}));

vi.mock('@/components/ui/drawer', () => ({
  Drawer: ({ children }: any) => (
    <div data-testid='mock-drawer'>{children}</div>
  ),
  DrawerContent: ({ children }: any) => (
    <div data-testid='mock-drawer-content'>{children}</div>
  ),
  DrawerDescription: ({ children }: any) => (
    <div data-testid='mock-drawer-description'>{children}</div>
  ),
  DrawerFooter: ({ children }: any) => (
    <div data-testid='mock-drawer-footer'>{children}</div>
  ),
  DrawerHeader: ({ children }: any) => (
    <div data-testid='mock-drawer-header'>{children}</div>
  ),
  DrawerTitle: ({ children }: any) => (
    <div data-testid='mock-drawer-title'>{children}</div>
  )
}));

vi.mock('next/image', () => ({
  default: (props: any) => <img data-testid='mock-image' {...props} />
}));

vi.mock('lucide-react', () => ({
  ArrowRightIcon: () => <svg data-testid='mock-arrow-right' />,
  BookText: () => <svg data-testid='mock-book-text' />,
  Calendar: () => <svg data-testid='mock-calendar' />,
  CalendarDaysIcon: () => <svg data-testid='mock-calendar-days' />,
  ClipboardClock: () => <svg data-testid='mock-clipboard-clock' />,
  FlaskConical: () => <svg data-testid='mock-flask-conical' />,
  Form: () => <svg data-testid='mock-form' />,
  HeartPulse: () => <svg data-testid='mock-heart-pulse' />,
  HospitalIcon: () => <svg data-testid='mock-hospital' />,
  MapPin: () => <svg data-testid='mock-map-pin' />,
  SearchIcon: () => <svg data-testid='mock-search-icon' />,
  UserPlus: () => <svg data-testid='mock-user-plus' />
}));

vi.mock('@/app/practitioner/practitioner-availability', () => ({
  default: ({ children }: any) => (
    <div data-testid='mock-practitioner-availability'>{children}</div>
  )
}));

vi.mock('@/app/practitioner/practitioner-filter', () => ({
  default: ({ value, onChange }: any) => (
    <div data-testid='mock-practitioner-filter' data-status={value.status}>
      <button
        data-testid='filter-select-active'
        onClick={() => onChange({ status: 'active' })}
      >
        Active
      </button>
      <button
        data-testid='filter-select-all'
        onClick={() => onChange({ status: 'all' })}
      >
        All
      </button>
    </div>
  )
}));

import { useAuth } from '@/context/auth/authContext';
import { dbGet } from '@/lib/indexeddb';
import { usePractitionerListing } from '@/services/clinic-practitioners';
import { useSearchParams } from 'next/navigation';

import Practitioner from '@/app/practitioner/page';

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  Wrapper.displayName = 'TestWrapper';
  return Wrapper;
}

beforeEach(() => {
  vi.clearAllMocks();

  vi.mocked(useAuth).mockReturnValue({
    isLoading: false,
    state: {
      isAuthenticated: true,
      userInfo: {
        role_name: 'Clinic Admin',
        fhirId: 'admin-1',
        fullname: 'Admin User',
        email: 'admin@clinic.com'
      }
    },
    dispatch: vi.fn()
  });

  vi.mocked(dbGet).mockResolvedValue(null);
});

describe('Practitioner page - listing mode (no id)', () => {
  it('renders listing when no id in URL', async () => {
    vi.mocked(useSearchParams).mockReturnValue(new URLSearchParams('') as any);
    vi.mocked(dbGet).mockImplementation((_store, args) => {
      if (args?.[1] === 'clinic_organization')
        return Promise.resolve({ value: 'org-1' });
      if (args?.[1] === 'practitioner_filter')
        return Promise.resolve({
          value: { status: 'all', locationId: 'loc-1' }
        });
      return Promise.resolve(null);
    });
    vi.mocked(usePractitionerListing).mockReturnValue({
      practitioners: [
        {
          id: 'prac-1',
          active: true,
          practitionerName: 'Dr. A',
          photoUrl: undefined,
          specialties: ['Cardiology'],
          healthcareServiceNames: ['Consultation'],
          practitionerRoleId: 'role-1'
        },
        {
          id: 'prac-2',
          active: true,
          practitionerName: 'Dr. B',
          photoUrl: undefined,
          specialties: ['Neurology'],
          healthcareServiceNames: ['MRI Scan'],
          practitionerRoleId: 'role-2'
        }
      ],
      isLoading: false,
      isError: false,
      isFetching: false
    });

    render(<Practitioner />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText('Dr. A')).toBeDefined();
      expect(screen.getByText('Dr. B')).toBeDefined();
    });

    // Verify location-based query was used from persisted filter
    expect(usePractitionerListing).toHaveBeenCalledWith('org-1', 'loc-1');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Manage practitioners' })
    ).toBeDefined();
    expect(screen.getByTestId('app-bar')).not.toHaveAttribute('data-title');
  });

  it('renders empty state when no practitioners found', async () => {
    vi.mocked(useSearchParams).mockReturnValue(new URLSearchParams('') as any);
    vi.mocked(dbGet).mockImplementation((_store, args) => {
      if (args?.[1] === 'clinic_organization')
        return Promise.resolve({ value: 'org-1' });
      return Promise.resolve(null);
    });
    vi.mocked(usePractitionerListing).mockReturnValue({
      practitioners: [],
      isLoading: false,
      isError: false,
      isFetching: false
    });

    render(<Practitioner />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText('No Practitioners Found')).toBeDefined();
    });
  });

  it('renders loading state when practitioner listing is loading', () => {
    vi.mocked(useSearchParams).mockReturnValue(new URLSearchParams('') as any);
    vi.mocked(dbGet).mockImplementation((_store, args) => {
      if (args?.[1] === 'clinic_organization')
        return Promise.resolve({ value: 'org-1' });
      return Promise.resolve(null);
    });
    vi.mocked(usePractitionerListing).mockReturnValue({
      practitioners: [],
      isLoading: true,
      isError: false,
      isFetching: true
    });

    render(<Practitioner />, { wrapper: createWrapper() });

    expect(screen.getByTestId('mock-loading-spinner')).toBeDefined();
  });

  it('uses clinicId for organization-based query when no filter is stored', async () => {
    vi.mocked(useSearchParams).mockReturnValue(new URLSearchParams('') as any);
    vi.mocked(dbGet).mockImplementation((_store, args) => {
      if (args?.[1] === 'clinic_organization')
        return Promise.resolve({ value: 'org-1' });
      // practitioner_filter not stored — return null
      return Promise.resolve(null);
    });
    vi.mocked(usePractitionerListing).mockReturnValue({
      practitioners: [
        {
          id: 'prac-1',
          active: true,
          practitionerName: 'Dr. C',
          photoUrl: undefined,
          specialties: ['General'],
          healthcareServiceNames: ['Check-up'],
          practitionerRoleId: 'role-3'
        }
      ],
      isLoading: false,
      isError: false,
      isFetching: false
    });

    render(<Practitioner />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText('Dr. C')).toBeDefined();
    });

    // Called with locationId as undefined
    expect(usePractitionerListing).toHaveBeenCalledWith('org-1', undefined);
  });

  it('shows filter when empty list but filters are active', async () => {
    vi.mocked(useSearchParams).mockReturnValue(new URLSearchParams('') as any);
    vi.mocked(dbGet).mockImplementation((_s, a) => {
      if (a?.[1] === 'clinic_organization')
        return Promise.resolve({ value: 'org-1' });
      if (a?.[1] === 'practitioner_filter')
        return Promise.resolve({ value: { status: 'active' } });
      return Promise.resolve(null);
    });
    vi.mocked(usePractitionerListing).mockReturnValue({
      practitioners: [],
      isLoading: false,
      isError: false,
      isFetching: false
    });

    render(<Practitioner />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByText('No Practitioners Found')).toBeDefined();
      expect(screen.getByTestId('mock-practitioner-filter')).toBeDefined();
    });
  });

  it('shows filtered-empty message when filter yields zero results', async () => {
    vi.mocked(useSearchParams).mockReturnValue(new URLSearchParams('') as any);
    vi.mocked(dbGet).mockImplementation((_s, a) => {
      if (a?.[1] === 'clinic_organization')
        return Promise.resolve({ value: 'org-1' });
      return Promise.resolve(null);
    });
    vi.mocked(usePractitionerListing).mockReturnValue({
      practitioners: [
        {
          id: 'p1',
          practitionerName: 'Dr. Alpha',
          specialties: ['Cardiology'],
          active: false,
          photoUrl: '/photo.jpg',
          healthcareServiceNames: [],
          practitionerRoleId: 'pr1'
        }
      ],
      isLoading: false,
      isError: false,
      isFetching: false
    });

    render(<Practitioner />, { wrapper: createWrapper() });

    screen.getByTestId('filter-select-active').click();

    await waitFor(() => {
      expect(screen.getByTestId('mock-practitioner-filter')).toBeDefined();
      expect(
        screen.getByText(/No practitioners match your filters/i)
      ).toBeDefined();
    });
  });
});
