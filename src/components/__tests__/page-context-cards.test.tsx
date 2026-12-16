import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { addDays, format } from 'date-fns';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PageContextCards } from '../page-context-cards';

const {
  mockUseAuth,
  mockPathname,
  mockUseUpcomingEvents,
  mockDbGet,
  mockFetch
} = vi.hoisted(() => ({
  mockUseAuth: vi.fn(),
  mockPathname: { current: '/record' },
  mockUseUpcomingEvents: vi.fn(),
  mockDbGet: vi.fn(),
  mockFetch: vi.fn()
}));

vi.mock('@/i18n', () => ({
  useTranslations: vi.fn(
    () => (key: string) => (key === 'see_all' ? 'See All' : key)
  )
}));

vi.mock('@/context/auth/authContext', () => ({
  useAuth: () => mockUseAuth()
}));

vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname.current,
  useSearchParams: () => new URLSearchParams()
}));

vi.mock('@/hooks/useUpcomingEvents', () => ({
  useUpcomingEvents: () => mockUseUpcomingEvents()
}));

vi.mock('@/lib/indexeddb', () => ({
  STORES: { uiPreferences: 'ui_preferences' },
  dbGet: (...args: unknown[]) => mockDbGet(...args)
}));

vi.mock('@/services/api/fhir-read', () => ({
  fetchFhirResource: (...args: unknown[]) => mockFetch(...args)
}));

vi.mock('@/services/api/research', () => ({
  useResearchProgress: () => ({ data: null, isLoading: false })
}));

vi.mock('@/components/schedule/upcoming-session', () => ({
  default: () => <div data-testid='upcoming-session'>Upcoming session</div>
}));

/** Renders the context cards inside a fresh query client. */
function renderCards() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  });
  return render(<PageContextCards />, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
  });
}

/** Builds a minimal appointment bundle with one slot on the given day. */
function appointmentBundle(dayOffset: number) {
  const start = format(addDays(new Date(), dayOffset), "yyyy-MM-dd'T'HH:mm:ss");
  return {
    resourceType: 'Bundle',
    type: 'searchset',
    total: 2,
    entry: [
      {
        resource: {
          resourceType: 'Appointment',
          id: 'appt-1',
          status: 'booked',
          slot: [{ reference: 'Slot/slot-1' }],
          participant: []
        }
      },
      {
        resource: {
          resourceType: 'Slot',
          id: 'slot-1',
          status: 'busy',
          start,
          end: start
        }
      }
    ]
  };
}

describe('PageContextCards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPathname.current = '/record';
    mockUseAuth.mockReturnValue({
      isLoading: false,
      state: {
        isAuthenticated: true,
        userInfo: { role_name: 'Patient' }
      }
    });
    mockUseUpcomingEvents.mockReturnValue({
      appointmentData: null,
      sessionData: null
    });
    mockDbGet.mockResolvedValue(null);
    mockFetch.mockResolvedValue({ name: '-' });
  });

  it('renders the upcoming session card with the See All link for an urgent session', () => {
    mockUseUpcomingEvents.mockReturnValue({
      appointmentData: appointmentBundle(1),
      sessionData: null
    });

    renderCards();

    expect(screen.getByTestId('upcoming-session')).toBeTruthy();
    const link = screen.getByRole('link', { name: 'See All' });
    expect(link.getAttribute('href')).toBe('/schedule');
  });

  it('renders the admin clinic card with the saved clinic name for a clinic admin', async () => {
    mockPathname.current = '/clinic';
    mockUseAuth.mockReturnValue({
      isLoading: false,
      state: {
        isAuthenticated: true,
        userInfo: { role_name: 'Clinic Admin' }
      }
    });
    mockDbGet.mockResolvedValue({ value: 'org-42' });
    mockFetch.mockResolvedValue({ name: 'Klinik Sehat' });

    renderCards();

    expect(await screen.findByText('Klinik Sehat')).toBeTruthy();
    expect(mockDbGet).toHaveBeenCalledWith('ui_preferences', [
      '',
      'clinic_organization'
    ]);
    expect(mockFetch).toHaveBeenCalledWith(
      '/fhir/Organization/org-42?_elements=name'
    );
  });

  it('renders nothing when no session, research or admin card is eligible', () => {
    mockPathname.current = '/schedule';
    mockUseAuth.mockReturnValue({
      isLoading: false,
      state: {
        isAuthenticated: true,
        userInfo: { role_name: 'Practitioner' }
      }
    });

    const { container } = renderCards();

    expect(container.firstChild).toBeNull();
  });
});
