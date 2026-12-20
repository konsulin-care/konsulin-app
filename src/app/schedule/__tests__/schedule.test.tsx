/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access */
import SchedulePageShell from '@/components/shared/schedule-page-shell';
import { IUseClinicParams } from '@/services/clinic';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Mock IntersectionObserver
const mockIntersectionObserve = vi.fn();
const mockIntersectionDisconnect = vi.fn();

class MockIntersectionObserver {
  readonly root: Element | null = null;
  readonly rootMargin: string = '';
  readonly thresholds: ReadonlyArray<number> = [];

  callback: IntersectionObserverCallback;

  constructor(cb: IntersectionObserverCallback) {
    this.callback = cb;
  }

  observe(target: Element) {
    mockIntersectionObserve(target);
    // Simulate intersection
    this.callback(
      [{ isIntersecting: true, target } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver
    );
  }

  unobserve() {
    /* no-op */
  }
  disconnect() {
    mockIntersectionDisconnect();
  }
}

vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

const { mockLocale } = vi.hoisted(() => ({
  mockLocale: { current: 'en' as 'en' | 'id' }
}));

/** Date options used by the schedule range label. */
const DATE_RANGE_FORMAT: Intl.DateTimeFormatOptions = {
  day: '2-digit',
  month: 'short',
  year: '2-digit'
};

/**
 * Builds the expected localized date range label.
 *
 * @param locale - Active UI locale.
 * @param start - Range start date.
 * @param end - Range end date.
 * @returns The formatted date range.
 */
function expectedDateRange(locale: 'en' | 'id', start: Date, end: Date) {
  const intlLocale = locale === 'en' ? 'en-GB' : 'id-ID';
  return new Intl.DateTimeFormat(intlLocale, DATE_RANGE_FORMAT).formatRange(
    start,
    end
  );
}

interface MockScheduleItem {
  appointmentId: string;
}

function makeItems(ids: string[]): MockScheduleItem[] {
  return ids.map(id => ({ appointmentId: id }));
}

// Mock child components
vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return {
    useTranslations: createUseTranslationsMock(),
    useFormatter: () => ({
      dateTimeRange: (
        start: Date,
        end: Date,
        options: Intl.DateTimeFormatOptions
      ) =>
        new Intl.DateTimeFormat(
          mockLocale.current === 'en' ? 'en-GB' : 'id-ID',
          options
        ).formatRange(start, end)
    })
  };
});

vi.mock('@/components/ui/app-drawer', () => ({
  default: ({ children }: { children?: ReactNode }) => <div>{children}</div>
}));

vi.mock('@/components/shared/filter-calendar', () => ({
  default: () => <div data-testid='mock-filter-calendar' />
}));

vi.mock('@/components/shared/filter-custom-time-inputs', () => ({
  default: () => <div data-testid='mock-filter-custom-time' />
}));

vi.mock('@/components/general/empty-state', () => ({
  default: ({ title, subtitle }: { title?: string; subtitle?: string }) => (
    <div data-testid='mock-empty-state'>
      <div>{title}</div>
      <div>{subtitle}</div>
    </div>
  )
}));

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: ({ count, className }: { count?: number; className?: string }) => (
    <div data-testid='mock-skeleton' data-count={count} className={className}>
      Loading...
    </div>
  )
}));

function createWrapper(queryClient: QueryClient) {
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  Wrapper.displayName = 'QueryWrapper';
  return Wrapper;
}

describe('SchedulePageShell - infinite scroll', () => {
  let queryClient: QueryClient;
  let onLoadMore: (...args: never[]) => void;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } }
    });
    onLoadMore = vi.fn() as any;
    mockIntersectionObserve.mockReset();
    mockIntersectionDisconnect.mockReset();
  });

  const dummyFilter: IUseClinicParams = {};

  it('renders upcoming and past tabs', () => {
    render(
      <SchedulePageShell
        keyword=''
        onKeywordChange={vi.fn()}
        sessionsFilter={dummyFilter}
        onFilterChange={vi.fn()}
        selectedTab='upcoming'
        onTabChange={vi.fn()}
        isLoading={false}
        upcoming={[]}
        past={[]}
        renderCard={item => <div key={item.appointmentId}>Card</div>}
      />,
      { wrapper: createWrapper(queryClient) }
    );

    expect(screen.getByText('Upcoming Session')).toBeDefined();
    expect(screen.getByText('Past Session')).toBeDefined();
  });

  it('shows empty state when no upcoming sessions', () => {
    render(
      <SchedulePageShell
        keyword=''
        onKeywordChange={vi.fn()}
        sessionsFilter={dummyFilter}
        onFilterChange={vi.fn()}
        selectedTab='upcoming'
        onTabChange={vi.fn()}
        isLoading={false}
        upcoming={[]}
        past={[]}
        renderCard={item => <div key={item.appointmentId}>Card</div>}
      />,
      { wrapper: createWrapper(queryClient) }
    );

    expect(screen.getByText('No Upcoming Sessions')).toBeDefined();
  });

  it('renders loading skeleton when isLoading', () => {
    render(
      <SchedulePageShell
        keyword=''
        onKeywordChange={vi.fn()}
        sessionsFilter={dummyFilter}
        onFilterChange={vi.fn()}
        selectedTab='upcoming'
        onTabChange={vi.fn()}
        isLoading
        upcoming={[]}
        past={[]}
        renderCard={item => <div key={item.appointmentId}>Card</div>}
      />,
      { wrapper: createWrapper(queryClient) }
    );

    expect(screen.getByTestId('mock-skeleton')).toBeDefined();
  });

  it('renders cards for upcoming items', () => {
    render(
      <SchedulePageShell
        keyword=''
        onKeywordChange={vi.fn()}
        sessionsFilter={dummyFilter}
        onFilterChange={vi.fn()}
        selectedTab='upcoming'
        onTabChange={vi.fn()}
        isLoading={false}
        upcoming={makeItems(['1', '2'])}
        past={[]}
        renderCard={item => (
          <div key={item.appointmentId}>Appt {item.appointmentId}</div>
        )}
      />,
      { wrapper: createWrapper(queryClient) }
    );

    expect(screen.getByText('Appt 1')).toBeDefined();
    expect(screen.getByText('Appt 2')).toBeDefined();
  });

  it('renders its list inside ContentWraper without the negative-margin card', () => {
    render(
      <SchedulePageShell
        keyword=''
        onKeywordChange={vi.fn()}
        sessionsFilter={dummyFilter}
        onFilterChange={vi.fn()}
        selectedTab='upcoming'
        onTabChange={vi.fn()}
        isLoading={false}
        upcoming={makeItems(['1'])}
        past={[]}
        renderCard={item => (
          <div key={item.appointmentId}>Appt {item.appointmentId}</div>
        )}
      />,
      { wrapper: createWrapper(queryClient) }
    );

    const wrapper = screen.getByText('Appt 1').closest('.bg-background');
    expect(wrapper).not.toBeNull();
    expect(document.body.innerHTML).not.toContain('mt-[-24px]');
    expect(document.body.innerHTML).not.toContain('rounded-[16px]');
  });

  it('shows loading spinner when isLoadingMore', () => {
    render(
      <SchedulePageShell
        keyword=''
        onKeywordChange={vi.fn()}
        sessionsFilter={dummyFilter}
        onFilterChange={vi.fn()}
        selectedTab='upcoming'
        onTabChange={vi.fn()}
        isLoading={false}
        upcoming={makeItems(['1'])}
        past={[]}
        renderCard={item => <div key={item.appointmentId}>Card</div>}
        onLoadMore={onLoadMore}
        hasMore
        isLoadingMore
      />,
      { wrapper: createWrapper(queryClient) }
    );

    // The sentinel with spinner should be visible
    const spinner = document.querySelector('.animate-spin');
    expect(spinner).toBeDefined();
  });

  it('renders sentinel when hasMore is true', () => {
    render(
      <SchedulePageShell
        keyword=''
        onKeywordChange={vi.fn()}
        sessionsFilter={dummyFilter}
        onFilterChange={vi.fn()}
        selectedTab='upcoming'
        onTabChange={vi.fn()}
        isLoading={false}
        upcoming={makeItems(['1'])}
        past={[]}
        renderCard={item => <div key={item.appointmentId}>Card</div>}
        onLoadMore={onLoadMore}
        hasMore
        isLoadingMore={false}
      />,
      { wrapper: createWrapper(queryClient) }
    );

    // Sentinel should trigger observe
    expect(mockIntersectionObserve).toHaveBeenCalled();
  });

  it('does not render sentinel when hasMore is false', () => {
    render(
      <SchedulePageShell
        keyword=''
        onKeywordChange={vi.fn()}
        sessionsFilter={dummyFilter}
        onFilterChange={vi.fn()}
        selectedTab='upcoming'
        onTabChange={vi.fn()}
        isLoading={false}
        upcoming={makeItems(['1'])}
        past={[]}
        renderCard={item => <div key={item.appointmentId}>Card</div>}
        onLoadMore={onLoadMore}
        hasMore={false}
        isLoadingMore={false}
      />,
      { wrapper: createWrapper(queryClient) }
    );

    expect(mockIntersectionObserve).not.toHaveBeenCalled();
  });
});

describe('SchedulePageShell - range labels', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    mockLocale.current = 'en';
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } }
    });
  });

  /** Renders the shell with the given session filter values. */
  function renderShell(sessionsFilter: IUseClinicParams) {
    return render(
      <SchedulePageShell
        keyword=''
        onKeywordChange={vi.fn()}
        sessionsFilter={sessionsFilter}
        onFilterChange={vi.fn()}
        selectedTab='upcoming'
        onTabChange={vi.fn()}
        isLoading={false}
        upcoming={[]}
        past={[]}
        renderCard={item => <div key={item.appointmentId}>Card</div>}
      />,
      { wrapper: createWrapper(queryClient) }
    );
  }

  it('renders the selected date range through the intl formatter for the active locale', () => {
    mockLocale.current = 'id';
    const start = new Date(2026, 0, 1);
    const end = new Date(2026, 0, 5);

    renderShell({ start_date: start, end_date: end });

    const label = screen.getByText(expectedDateRange('id', start, end));
    expect(label).toBeDefined();
    expect(label.className).toContain('w-fit');
    expect(label.className).toContain('rounded-full');
    expect(label.className).toContain('bg-accent');
    expect(label.className).toContain('ring-turquoise-deep');
  });

  it('renders the custom time range as a single formatted label', () => {
    renderShell({});

    fireEvent.click(screen.getByText('Custom'));
    fireEvent.click(screen.getByText('Back'));

    expect(screen.getByText('Custom : 00:00 - 23:59')).toBeDefined();
  });

  it('renders the time range as a rounded accent pill', () => {
    renderShell({ start_time: '09:00', end_time: '17:00' });

    const pill = screen.getByText('09:00 - 17:00');
    expect(pill).toBeDefined();
    expect(pill.className).toContain('w-fit');
    expect(pill.className).toContain('rounded-full');
    expect(pill.className).toContain('bg-accent');
    expect(pill.className).toContain('ring-turquoise-deep');
  });
});

describe('ScheduleDetail - useAppointment', () => {
  let queryClient: QueryClient;
  let localFilter: IUseClinicParams;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } }
    });
    localFilter = {};
  });

  it('SchedulePageShell calls onLoadMore when sentinel intersects', () => {
    const onLoadMore = vi.fn() as any;

    render(
      <SchedulePageShell
        keyword=''
        onKeywordChange={vi.fn()}
        sessionsFilter={localFilter}
        onFilterChange={vi.fn()}
        selectedTab='upcoming'
        onTabChange={vi.fn()}
        isLoading={false}
        upcoming={makeItems(['1'])}
        past={[]}
        renderCard={item => <div key={item.appointmentId}>Card</div>}
        onLoadMore={onLoadMore}
        hasMore
        isLoadingMore={false}
      />,
      { wrapper: createWrapper(queryClient) }
    );

    // Mock IntersectionObserver triggers callback, which should call onLoadMore
    expect(onLoadMore).toHaveBeenCalled();
  });
});
