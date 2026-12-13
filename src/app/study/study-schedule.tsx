'use client';

import { format, isValid, parseISO } from 'date-fns';
import { enUS } from 'date-fns/locale/en-US';
import { id as idLocale } from 'date-fns/locale/id';
import { useState } from 'react';

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger
} from '@/components/ui/collapsible';
import { useTranslations } from '@/i18n';
import { useLocale } from '@/lib/locale';
import { formatBatchDate } from '@/utils/format-batch-date';

/** One batch date range shown in the schedule. */
export interface ScheduleBatch {
  start: string;
  end: string;
}

export interface StudyScheduleProps {
  batches: ScheduleBatch[];
  headingLevel?: 'h1' | 'h2' | 'h3';
  /** Reference day in `yyyy-MM-dd`; defaults to today's local date. */
  today?: string;
}

/** Timeline state of one batch relative to the reference day. */
type ScheduleStatus = 'done' | 'now' | 'upcoming';

/** One renderable schedule row: batch number, labels and timeline status. */
interface ScheduleRow {
  index: number;
  start: string;
  end: string;
  startIso: string;
  endIso: string;
  status: ScheduleStatus;
}

type Translate = (
  key: string,
  values?: Record<string, string | number>
) => string;

/**
 * Normalise a batch date to `yyyy-MM-dd`.
 * @param value - raw ISO date from the study
 * @returns the date part, or '' when the value is not a valid date
 */
function toIsoDate(value: string): string {
  const parsed = parseISO(value);
  if (!isValid(parsed)) return '';
  return format(parsed, 'yyyy-MM-dd');
}

/**
 * Classify a batch against the reference day.
 * @param startIso - normalised start date, may be empty
 * @param endIso - normalised end date, may be empty
 * @param today - reference day in `yyyy-MM-dd`
 * @returns `done` after the end, `now` inside the window, else `upcoming`
 */
function statusOf(
  startIso: string,
  endIso: string,
  today: string
): ScheduleStatus {
  const start = startIso === '' ? endIso : startIso;
  const end = endIso === '' ? startIso : endIso;
  if (end !== '' && end < today) return 'done';
  if (start !== '' && start <= today) return 'now';
  return 'upcoming';
}

/**
 * Format one date as a locale-aware month and year.
 * @param isoDate - normalised date
 * @param locale - active UI locale
 * @returns e.g. `Jul 2026`
 */
function monthYear(
  isoDate: string,
  locale: ReturnType<typeof useLocale>
): string {
  return format(parseISO(isoDate), 'MMM yyyy', {
    locale: locale === 'id' ? idLocale : enUS
  });
}

/**
 * Format the overall span of the schedule as month and year.
 *
 * Same-year spans drop the repeated year: `Jul–Dec 2026`.
 *
 * @param firstIso - start of the first batch
 * @param lastIso - end of the last batch
 * @param locale - active UI locale
 * @returns the month range, or '' when neither side is known
 */
function monthRange(
  firstIso: string,
  lastIso: string,
  locale: ReturnType<typeof useLocale>
): string {
  if (firstIso === '' && lastIso === '') return '';
  if (firstIso === '') return monthYear(lastIso, locale);
  if (lastIso === '') return monthYear(firstIso, locale);
  const first = parseISO(firstIso);
  const last = parseISO(lastIso);
  const dfLocale = locale === 'id' ? idLocale : enUS;
  if (first.getFullYear() === last.getFullYear()) {
    const firstMonth = format(first, 'MMM', { locale: dfLocale });
    return `${firstMonth}\u2013${monthYear(lastIso, locale)}`;
  }
  return `${monthYear(firstIso, locale)} \u2013 ${monthYear(lastIso, locale)}`;
}

/**
 * Format the batches and drop the ones without any date.
 *
 * Draft batches keep their original position: a skipped batch does not
 * renumber the batches that follow it.
 *
 * @param batches - batch date ranges
 * @param locale - active UI locale
 * @param today - reference day in `yyyy-MM-dd`
 * @returns one row per batch that has at least one date
 */
function toScheduleRows(
  batches: readonly ScheduleBatch[],
  locale: ReturnType<typeof useLocale>,
  today: string
): ScheduleRow[] {
  const rows: ScheduleRow[] = [];
  batches.forEach((batch, index) => {
    const start = formatBatchDate(batch.start, locale);
    const end = formatBatchDate(batch.end, locale);
    if (start === '' && end === '') return;
    const startIso = toIsoDate(batch.start);
    const endIso = toIsoDate(batch.end);
    rows.push({
      index,
      start,
      end,
      startIso,
      endIso,
      status: statusOf(startIso, endIso, today)
    });
  });
  return rows;
}

/**
 * Join the known sides of a batch into one label.
 * @param row - formatted batch dates
 * @returns `start – end`, or the single known date
 */
function rowLabel(row: ScheduleRow): string {
  if (row.start !== '' && row.end !== '')
    return `${row.start} \u2013 ${row.end}`;
  return row.start === '' ? row.end : row.start;
}

/**
 * Resolve the status line of one row.
 * @param row - schedule row
 * @param t - research translator
 * @returns the status label shown under the dates
 */
function statusLabel(row: ScheduleRow, t: Translate): string {
  if (row.status === 'done') return t('overview.schedule_done');
  if (row.status === 'now') {
    return t('overview.schedule_now', {
      date: row.end === '' ? row.start : row.end
    });
  }
  return t('overview.schedule_upcoming');
}

/**
 * Read the known date on one side of a row.
 * @param row - schedule row, possibly missing
 * @param side - which side of the batch to read
 * @returns the requested date, falling back to the other side, or ''
 */
function edgeIso(row: ScheduleRow | undefined, side: 'start' | 'end'): string {
  if (row === undefined) return '';
  if (side === 'start') return row.startIso === '' ? row.endIso : row.startIso;
  return row.endIso === '' ? row.startIso : row.endIso;
}

/**
 * Classes of the numbered timeline marker.
 * @param status - timeline state of the row
 * @returns Tailwind classes for the marker
 */
function markerClass(status: ScheduleStatus): string {
  if (status === 'now') return 'bg-primary text-primary-foreground';
  if (status === 'done') return 'bg-muted text-muted-foreground';
  return 'border border-border bg-background text-muted-foreground';
}

/**
 * Renders one vertical timeline entry.
 * @param props - schedule row and research translator
 * @returns the timeline list item
 */
function ScheduleRowItem({
  row,
  t
}: Readonly<{ row: ScheduleRow; t: Translate }>) {
  const isNow = row.status === 'now';
  return (
    <li
      data-testid={`schedule-row-${row.index}`}
      aria-current={isNow ? 'step' : undefined}
      className='relative flex gap-3 pb-4 last:pb-0'
    >
      <span className='relative flex size-6 shrink-0 items-center justify-center'>
        {isNow ? (
          <span
            aria-hidden='true'
            className='bg-primary/40 absolute inset-0 animate-ping rounded-full motion-reduce:animate-none'
          />
        ) : null}
        <span
          className={`relative flex size-6 items-center justify-center rounded-full text-xs font-medium ${markerClass(row.status)}`}
        >
          {row.index + 1}
        </span>
      </span>
      <div className='flex flex-col gap-0.5'>
        <span className='text-sm font-medium'>{rowLabel(row)}</span>
        <span
          className={`text-xs ${
            isNow ? 'text-primary font-medium' : 'text-muted-foreground'
          }`}
        >
          {statusLabel(row, t)}
        </span>
      </div>
    </li>
  );
}

/**
 * Lists the date range of every batch of a study as a timeline.
 *
 * Batches without any date are skipped, so a draft study whose batches are
 * not scheduled yet renders no schedule section at all. Batches that already
 * ended are grouped behind a collapsible toggle.
 *
 * @param props - batch date ranges, heading level and optional reference day
 * @returns the schedule section, or null when no batch has a date
 */
export function StudySchedule({
  batches,
  headingLevel,
  today
}: Readonly<StudyScheduleProps>) {
  const t = useTranslations('research');
  const locale = useLocale();
  const [pastOpen, setPastOpen] = useState(false);
  const Heading = headingLevel ?? 'h3';
  const reference = today ?? format(new Date(), 'yyyy-MM-dd');
  const rows = toScheduleRows(batches, locale, reference);
  if (rows.length === 0) return null;

  const pastRows = rows.filter(row => row.status === 'done');
  const activeRows = rows.filter(row => row.status !== 'done');
  const firstIso = edgeIso(rows.at(0), 'start');
  const lastIso = edgeIso(rows.at(-1), 'end');
  const range = monthRange(firstIso, lastIso, locale);

  return (
    <section className='flex flex-col gap-3'>
      <div className='flex flex-col gap-1'>
        <Heading className='text-sm font-semibold'>
          {t('overview.schedule_heading')}
        </Heading>
        <p className='text-muted-foreground text-xs'>
          {t('overview.schedule_summary', { count: rows.length, range })}
        </p>
      </div>
      {pastRows.length > 0 ? (
        <Collapsible open={pastOpen} onOpenChange={setPastOpen}>
          <CollapsibleTrigger className='text-muted-foreground text-left text-xs font-medium underline-offset-4 hover:underline'>
            {pastOpen
              ? t('overview.schedule_hide_past')
              : t('overview.schedule_show_past', { count: pastRows.length })}
          </CollapsibleTrigger>
          <CollapsibleContent
            forceMount
            hidden={!pastOpen}
            className='data-[state=open]:animate-accordion-down mt-3 data-[state=open]:motion-reduce:animate-none'
          >
            <ol className='flex flex-col'>
              {pastRows.map(row => (
                <ScheduleRowItem key={row.index} row={row} t={t} />
              ))}
            </ol>
          </CollapsibleContent>
        </Collapsible>
      ) : null}
      <ol className='flex flex-col'>
        {activeRows.map(row => (
          <ScheduleRowItem key={row.index} row={row} t={t} />
        ))}
      </ol>
    </section>
  );
}
