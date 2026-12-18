/* eslint-disable react/display-name */

import { render, screen, waitFor } from '@testing-library/react';
import { type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
type MockEmptyStateProps = Pick<React.ComponentProps<'div'>, 'children'> & {
  title?: string;
  subtitle?: string;
};

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('next/navigation', () => ({
  useRouter: vi.fn().mockReturnValue({ push: vi.fn(), back: vi.fn() }),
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
  dbGet: vi.fn()
}));

vi.mock('@/services/api', () => ({
  getAPI: vi.fn()
}));

vi.mock('@/services/clinic-practitioners', () => ({
  usePractitionerListing: vi.fn(),
  useDetailPractitioner: vi.fn().mockReturnValue({
    newData: undefined,
    isLoading: false,
    isError: false,
    isFetching: false
  }),
  useOrganizationLocations: vi.fn().mockReturnValue({
    locations: [],
    isLoading: false,
    isError: false,
    isFetching: false
  }),
  usePractitionerRoleHealthcareServices: vi.fn()
}));

vi.mock('@/services/clinicians', () => ({
  useGetPractitionerRoleWorkingLocations: vi.fn().mockReturnValue({
    data: undefined,
    isLoading: false,
    isError: false,
    refetch: vi.fn()
  })
}));

vi.mock('@/components/general/empty-state', () => ({
  default: ({ title, subtitle }: MockEmptyStateProps) => (
    <div data-testid='mock-empty-state'>
      <div>{title}</div>
      <div>{subtitle}</div>
    </div>
  )
}));

vi.mock('@/components/icons', () => ({
  LoadingSpinnerIcon: (props: Record<string, unknown>) => (
    <svg data-testid='mock-loading-spinner' {...props} />
  )
}));

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    ...props
  }: {
    children: React.ReactNode;
    href: string;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  )
}));

vi.mock('@/components/app-bar', async () => {
  const { useNavTitle } = await import('@/components/app-bar/nav-title');
  const { BackControl } = await import('@/components/app-bar/parent-link');
  return {
    AppBar: ({
      subtitle,
      parents
    }: {
      subtitle?: string;
      parents?: { label: string; href: string }[];
    }) => (
      <header
        data-testid='app-bar'
        data-subtitle={subtitle ?? ''}
        data-parents={JSON.stringify(parents ?? [])}
      >
        <BackControl parents={parents} />
      </header>
    ),
    PageHeading: ({ children }: { children: React.ReactNode }) => (
      <h1>{children}</h1>
    ),
    useNavTitle
  };
});

vi.mock('@/components/practitioner/practitioner-card', () => ({
  PractitionerCard: ({
    practitionerName,
    practitionerRoleId
  }: {
    practitionerName?: string;
    practitionerRoleId?: string;
  }) => (
    <div data-testid='mock-practitioner-card' data-role-id={practitionerRoleId}>
      {practitionerName}
    </div>
  )
}));

vi.mock('@/app/practitioner/role-management-shell', () => ({
  default: () => <div data-testid='mock-shell'>Admin Shell</div>
}));

import { useAuth } from '@/context/auth/authContext';
import { dbGet } from '@/lib/indexeddb';
import { usePractitionerListing } from '@/services/clinic-practitioners';
import { useSearchParams } from 'next/navigation';

import Practitioner from '../page';

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

describe('Practitioner page - app bar parents', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();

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

    vi.mocked(dbGet).mockImplementation((_store, args) => {
      if (args?.[1] === 'clinic_organization')
        return Promise.resolve({ value: 'org-1' });
      if (args?.[1] === 'selected_location')
        return Promise.resolve({ value: 'loc-1' });
      return Promise.resolve(null);
    });

    vi.mocked(usePractitionerListing).mockReturnValue({
      practitioners: [],
      isLoading: false,
      isError: false,
      isFetching: false
    });
  });

  it('shows the in-app back control in detail mode when history is available', async () => {
    sessionStorage.setItem('konsulin_route_history_marker', '/practitioner');
    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams('id=role-123') as unknown as ReturnType<
        typeof useSearchParams
      >
    );

    render(<Practitioner />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByTestId('app-bar')).toBeInTheDocument();
    });

    const appBar = screen.getByTestId('app-bar');
    expect(appBar).not.toHaveAttribute('data-title');
    expect(screen.getByRole('button', { name: 'Go back' })).toBeInTheDocument();
    expect(appBar).toHaveAttribute('data-parents', '[]');
  });

  it('falls back to a parent link on a cold entry in listing mode', async () => {
    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams('') as unknown as ReturnType<typeof useSearchParams>
    );

    render(<Practitioner />, { wrapper: createWrapper() });

    await waitFor(() => {
      expect(screen.getByTestId('app-bar')).toBeInTheDocument();
    });

    const appBar = screen.getByTestId('app-bar');
    expect(appBar).not.toHaveAttribute('data-title');
    const link = screen.getByRole('link', { name: 'Go back' });
    expect(link).toHaveAttribute('href', '/');
    expect(appBar).toHaveAttribute('data-parents', '[]');
  });
});
