'use client';

import SessionFilter from '@/app/schedule/session-filter';
import ContentWraper from '@/components/general/content-wraper';
import EmptyState from '@/components/general/empty-state';
import { LoadingSpinnerIcon } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { InputWithIcon } from '@/components/ui/input-with-icon';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useFormatter, useTranslations } from '@/i18n';
import { IUseClinicParams } from '@/services/clinic';
import { SearchIcon } from 'lucide-react';
import { Fragment, ReactNode, useEffect, useRef } from 'react';
import type { DateTimeFormatOptions } from 'use-intl/core';

/** Date options matching the compact day-month-year range label. */
const DATE_RANGE_FORMAT: DateTimeFormatOptions = {
  day: '2-digit',
  month: 'short',
  year: '2-digit'
};

type Props<T> = {
  readonly keyword: string;
  readonly onKeywordChange: (value: string) => void;
  readonly sessionsFilter: IUseClinicParams;
  readonly onFilterChange: (filter: IUseClinicParams) => void;
  readonly selectedTab: string;
  readonly onTabChange: (value: string) => void;
  readonly isLoading: boolean;
  readonly upcoming: readonly T[];
  readonly past: readonly T[];
  readonly renderCard: (item: T) => ReactNode;
  readonly onLoadMore?: () => void;
  readonly hasMore?: boolean;
  readonly isLoadingMore?: boolean;
};

/**
 *
 */
/** Sentinel at bottom of scroll area to trigger next page load. */
function InfiniteScrollSentinel({
  onLoadMore,
  hasMore,
  isLoadingMore
}: {
  readonly onLoadMore?: () => void;
  readonly hasMore?: boolean;
  readonly isLoadingMore?: boolean;
}) {
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !onLoadMore || !hasMore) {
      return;
    }

    const observer = new IntersectionObserver(
      entries => {
        if (entries[0]?.isIntersecting && !isLoadingMore) {
          onLoadMore();
        }
      },
      { threshold: 0.1 }
    );

    observer.observe(node);

    return () => {
      observer.disconnect();
    };
    /* eslint consistent-return: off -- useEffect cleanup pattern */
  }, [hasMore, isLoadingMore, onLoadMore]);

  if (!hasMore) return null;

  return (
    <div ref={sentinelRef} className='h-4'>
      {isLoadingMore && (
        <div className='flex justify-center py-4'>
          <LoadingSpinnerIcon width={24} height={24} className='animate-spin' />
        </div>
      )}
    </div>
  );
}

/**
 *
 */
export default function SchedulePageShell<T extends { appointmentId: string }>({
  keyword,
  onKeywordChange,
  sessionsFilter,
  onFilterChange,
  selectedTab,
  onTabChange,
  isLoading,
  upcoming,
  past,
  renderCard,
  onLoadMore,
  hasMore,
  isLoadingMore
}: Props<T>) {
  const t = useTranslations('common');
  const format = useFormatter();
  return (
    // skipcq: JS-0415 — nesting inherent to shell layout
    <ContentWraper>
      <div className='w-full p-4'>
        <div className='flex gap-4'>
          <InputWithIcon
            value={keyword}
            onChange={event => onKeywordChange(event.target.value)}
            placeholder={t('schedule.search')}
            className='text-primary bg-muted mr-4 h-[50px] w-full border-0'
            startIcon={
              <SearchIcon className='text-turquoise-deep' width={16} />
            }
          />
          <SessionFilter
            onChange={(filter: IUseClinicParams) => {
              onFilterChange(filter);
            }}
            type={selectedTab}
            initialFilter={sessionsFilter}
          />
        </div>

        <div className='mb-4 flex gap-4'>
          {sessionsFilter.start_date && sessionsFilter.end_date && (
            <Badge className='bg-accent text-accent-foreground ring-turquoise-deep mt-4 rounded-md px-4 py-[3px] font-normal ring-1'>
              {format.dateTimeRange(
                sessionsFilter.start_date,
                sessionsFilter.end_date,
                DATE_RANGE_FORMAT
              )}
            </Badge>
          )}
          {sessionsFilter.start_time && sessionsFilter.end_time && (
            <Badge className='bg-accent text-accent-foreground ring-turquoise-deep mt-4 rounded-md px-4 py-[3px] font-normal ring-1'>
              {t('time_range', {
                start: sessionsFilter.start_time,
                end: sessionsFilter.end_time
              })}
            </Badge>
          )}
        </div>

        <Tabs
          defaultValue='upcoming'
          className='w-full'
          value={selectedTab}
          onValueChange={value => onTabChange(value)}
        >
          <TabsList className='grid w-full grid-cols-2 bg-transparent'>
            <TabsTrigger
              className='border-turquoise-deep data-[state=active]:text-turquoise-deep rounded-none data-[state=active]:border-b-2 data-[state=active]:font-bold data-[state=active]:shadow-none'
              value='upcoming'
            >
              {t('schedule.upcoming_session')}
            </TabsTrigger>
            <TabsTrigger
              className='border-turquoise-deep data-[state=active]:text-turquoise-deep rounded-none data-[state=active]:border-b-2 data-[state=active]:font-bold data-[state=active]:shadow-none'
              value='past'
            >
              {t('schedule.past_session')}
            </TabsTrigger>
          </TabsList>
          {isLoading ? (
            <Skeleton
              count={4}
              className='bg-muted mt-4 h-[100px] w-full rounded-lg'
            />
          ) : (
            <>
              <TabsContent value='upcoming'>
                {upcoming.length === 0 ? (
                  <EmptyState
                    className='py-16'
                    title={t('schedule.no_upcoming_title')}
                    subtitle={t('schedule.no_upcoming_subtitle')}
                  />
                ) : (
                  upcoming.map(item => (
                    <Fragment key={item.appointmentId}>
                      {renderCard(item)}
                    </Fragment>
                  ))
                )}
              </TabsContent>
              <TabsContent value='past'>
                {past.length === 0 ? (
                  <EmptyState
                    className='py-16'
                    title={t('schedule.no_past_title')}
                    subtitle={t('schedule.no_past_subtitle')}
                  />
                ) : (
                  past.map(item => (
                    <Fragment key={item.appointmentId}>
                      {renderCard(item)}
                    </Fragment>
                  ))
                )}
              </TabsContent>
            </>
          )}

          <InfiniteScrollSentinel
            onLoadMore={onLoadMore}
            hasMore={hasMore}
            isLoadingMore={isLoadingMore}
          />
        </Tabs>
      </div>
    </ContentWraper>
  );
}
