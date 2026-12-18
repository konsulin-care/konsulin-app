'use client';

import { AppBar, PageHeading, type Crumb } from '@/components/app-bar';
import ContentWraper from '@/components/general/content-wraper';
import RecordCard from '@/components/shared/record-card';
import { Badge } from '@/components/ui/badge';
import { InputWithIcon } from '@/components/ui/input-with-icon';
import { Skeleton } from '@/components/ui/skeleton';
import { typeMappings } from '@/constants/record';
import { Roles } from '@/constants/roles';
import { useAuth } from '@/context/auth/authContext';
import { useInfiniteScroll } from '@/hooks/useInfiniteScroll';
import { usePatientRecords } from '@/hooks/usePatientRecords';
import { usePractitionerRecords } from '@/hooks/usePractitionerRecords';
import { useSearchWithFallback } from '@/hooks/useSearchWithFallback';
import { useTranslations } from '@/i18n';
import type { IRecord } from '@/types/record';
import { format } from 'date-fns';
import { SearchIcon } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import type { IRecordParams } from './record-filter';
import RecordFilter from './record-filter';

type Props = {
  readonly patientId: string;
  readonly parents?: readonly Crumb[];
};

/** Date range badge content. */
function DateBadgeContent({
  start,
  end
}: Readonly<{ start: Date; end: Date }>) {
  if (start === end) return <>{format(start, 'dd MMM yy')}</>;
  return (
    <>
      {format(start, 'dd MMM yy')} - {format(end, 'dd MMM yy')}
    </>
  );
}

/** Flatten a FHIR value field into a display string. */
function flattenResult(v: unknown): string {
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) {
    return (v as Array<{ value?: string }>).map(s => s.value ?? '').join(' ');
  }
  return '';
}

/** Active type and date filter badges with click-to-clear handlers. */
function ActiveFilterBadges({
  selectedTypes,
  filterParams,
  typeBadgeLabel,
  clearBadge
}: Readonly<{
  selectedTypes: readonly string[];
  filterParams: IRecordParams;
  typeBadgeLabel: (code: string) => string;
  clearBadge: (field: string, code?: string) => void;
}>) {
  const { start_date: startDate, end_date: endDate } = filterParams;
  const showDate = Boolean(startDate) && Boolean(endDate);
  if (selectedTypes.length === 0 && !showDate) return null;
  return (
    <div className='flex flex-wrap gap-2'>
      {selectedTypes.map(code => (
        <Badge
          key={code}
          className='bg-accent text-accent-foreground ring-turquoise-deep cursor-pointer rounded-md px-4 py-[3px] font-normal ring-1'
          onClick={() => clearBadge('type', code)}
        >
          {typeBadgeLabel(code)}
        </Badge>
      ))}
      {showDate && startDate && endDate && (
        <Badge
          className='bg-accent text-accent-foreground ring-turquoise-deep cursor-pointer rounded-md px-4 py-[3px] font-normal ring-1'
          onClick={() => clearBadge('date')}
        >
          <DateBadgeContent start={startDate} end={endDate} />
        </Badge>
      )}
    </div>
  );
}

/** Shared page app bar used by all render branches. */
function TimelineAppBar({
  subtitle,
  parents
}: Readonly<{ subtitle?: string; parents?: readonly Crumb[] }>) {
  return <AppBar subtitle={subtitle} parents={parents} />;
}

/**
 * Timeline view of patient records with search bar and filter drawer.
 *
 * Replaces the old toggle pills with a search+filter pattern matching /clinic.
 */
export default function RecordTimeline({ patientId, parents }: Props) {
  const t = useTranslations('common');
  const headerT = useTranslations('page-header');
  const { state: authState } = useAuth();
  const isPatient = authState.userInfo?.role_name === Roles.Patient;

  const [filterParams, setFilterParams] = useState<IRecordParams>({});
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Extract date params for server-side filtering
  const startDate = filterParams.start_date
    ? format(filterParams.start_date, 'yyyy-MM-dd')
    : undefined;
  const endDate = filterParams.end_date
    ? format(filterParams.end_date, 'yyyy-MM-dd')
    : undefined;

  const patientHook = usePatientRecords(
    isPatient ? patientId : null,
    startDate,
    endDate
  );
  const practitionerHook = usePractitionerRecords(
    isPatient ? null : patientId,
    startDate,
    endDate
  );

  const {
    records,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    titlesLoading
  } = isPatient ? patientHook : practitionerHook;

  const sentinelRef = useInfiniteScroll<HTMLDivElement>(fetchNextPage, {
    enabled: hasNextPage && !isFetchingNextPage
  });

  // ---- Client-side type filter ----
  const selectedTypes = useMemo(
    () => filterParams.type ?? [],
    [filterParams.type]
  );
  const typeFilteredRecords = useMemo(
    () =>
      selectedTypes.length === 0
        ? records
        : records.filter(r => selectedTypes.includes(r.type)),
    [records, selectedTypes]
  );

  // ---- Client-side search ----
  const serverSearch = useCallback(() => Promise.resolve([] as IRecord[]), []);

  const { filteredData: searchedRecords } = useSearchWithFallback({
    data: typeFilteredRecords,
    searchFields: [
      { path: 'title' },
      { path: 'result', transform: flattenResult },
      { path: 'practitionerProfile.name' }
    ],
    serverSearchFunction: serverSearch,
    searchTerm,
    debounceDelay: 1000
  });

  /** Active filter label for a record type code, resolved via i18n key. */
  const typeBadgeLabel = (code: string): string => {
    const key = typeMappings[code]?.labelKey;
    return key ? t(key) : code;
  };

  /** Handle filter drawer change — store the params. */
  const handleFilterChange = useCallback((filter: IRecordParams) => {
    setFilterParams(filter);
  }, []);

  /** Clear a single badge by field. */
  const clearBadge = useCallback((field: string, code?: string) => {
    setFilterParams(prev => {
      if (field === 'type' && code) {
        const next = (prev.type ?? []).filter(c => c !== code);
        return { ...prev, type: next.length > 0 ? next : undefined };
      }
      if (field === 'date') {
        return {
          ...prev,
          start_date: undefined,
          end_date: undefined
        };
      }
      return prev;
    });
  }, []);

  const displayRecords = useMemo(
    () => (searchTerm ? searchedRecords : typeFilteredRecords),
    [searchTerm, searchedRecords, typeFilteredRecords]
  );

  const subtitle = isLoading
    ? undefined
    : headerT('subtitle_records', { count: records.length });

  // ---- Loading state ----
  if (isLoading) {
    return (
      <>
        <TimelineAppBar parents={parents} />
        <ContentWraper className='overflow-x-hidden pb-20'>
          <PageHeading className='px-4 pt-4'>{t('record.title')}</PageHeading>
          <div
            data-testid='timeline-skeleton'
            className='flex flex-col gap-2 p-4'
          >
            <Skeleton className='h-[80px] w-full' />
            <Skeleton className='h-[80px] w-full' />
            <Skeleton className='h-[80px] w-full' />
          </div>
        </ContentWraper>
      </>
    );
  }

  // ---- Empty state ----
  if (records.length === 0) {
    return (
      <>
        <TimelineAppBar subtitle={subtitle} parents={parents} />
        <ContentWraper className='overflow-x-hidden pb-20'>
          <PageHeading className='px-4 pt-4'>{t('record.title')}</PageHeading>
          <div className='flex flex-col items-center justify-center py-16'>
            <p className='text-muted-foreground'>{t('record.no_records')}</p>
          </div>
        </ContentWraper>
      </>
    );
  }

  // ---- Normal render ----
  return (
    <>
      <TimelineAppBar subtitle={subtitle} parents={parents} />

      <ContentWraper className='overflow-x-hidden pb-20'>
        <PageHeading className='px-4 pt-4'>{t('record.title')}</PageHeading>
        <div className='w-full p-4'>
          {/* Search + Filter row */}
          <div className='flex gap-4'>
            <InputWithIcon
              value={searchTerm}
              onChange={event => setSearchTerm(event.target.value)}
              placeholder={t('record.search_placeholder')}
              className='text-primary bg-muted mr-4 h-[50px] w-full border-0'
              startIcon={
                <SearchIcon className='text-turquoise-deep' width={16} />
              }
            />
            <RecordFilter onChange={handleFilterChange} />
          </div>

          {/* Active filter badges */}
          <ActiveFilterBadges
            selectedTypes={selectedTypes}
            filterParams={filterParams}
            typeBadgeLabel={typeBadgeLabel}
            clearBadge={clearBadge}
          />

          {/* Records list */}
          <div className='flex flex-col gap-4'>
            {displayRecords.map(record => (
              <div key={record.id} className='group'>
                <RecordCard
                  record={record}
                  patientId={patientId}
                  titlesLoading={titlesLoading}
                />
              </div>
            ))}
          </div>

          {/* Loading indicator for next page */}
          {isFetchingNextPage && (
            <div className='flex justify-center py-4'>
              <Skeleton className='h-[60px] w-full max-w-md' />
            </div>
          )}

          {/* Sentinel for infinite scroll */}
          {hasNextPage && <div ref={sentinelRef} className='h-1 w-full' />}
        </div>
      </ContentWraper>
    </>
  );
}
