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
}

/** One renderable schedule row: original batch number plus formatted dates. */
interface ScheduleRow {
  index: number;
  start: string;
  end: string;
}

/**
 * Format the batches and drop the ones without any date.
 *
 * Draft batches keep their original position: a skipped batch does not
 * renumber the batches that follow it.
 *
 * @param batches - batch date ranges
 * @param locale - active UI locale
 * @returns one row per batch that has at least one date
 */
function toScheduleRows(
  batches: readonly ScheduleBatch[],
  locale: ReturnType<typeof useLocale>
): ScheduleRow[] {
  const rows: ScheduleRow[] = [];
  batches.forEach((batch, index) => {
    const start = formatBatchDate(batch.start, locale);
    const end = formatBatchDate(batch.end, locale);
    if (start === '' && end === '') return;
    rows.push({ index, start, end });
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
 * Lists the date range of every batch of a study.
 *
 * Batches without any date are skipped, so a draft study whose batches are
 * not scheduled yet renders no schedule section at all.
 *
 * @param props - batch date ranges and the heading level to use
 * @returns the schedule section, or null when no batch has a date
 */
export function StudySchedule({
  batches,
  headingLevel
}: Readonly<StudyScheduleProps>) {
  const t = useTranslations('research');
  const locale = useLocale();
  const Heading = headingLevel ?? 'h3';
  const rows = toScheduleRows(batches, locale);
  if (rows.length === 0) return null;
  return (
    <section className='flex flex-col gap-2'>
      <Heading className='text-sm font-semibold'>
        {t('overview.schedule_heading')}
      </Heading>
      <ol className='flex flex-col gap-1 text-sm'>
        {rows.map(row => (
          <li
            key={`${row.start}-${row.end}-${row.index}`}
            data-testid={`schedule-row-${row.index}`}
          >
            <span className='text-muted-foreground'>{row.index + 1}</span>{' '}
            <span>{rowLabel(row)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
