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

/**
 * Lists the date range of every batch of a study.
 * @param props - batch date ranges and the heading level to use
 * @returns the schedule section, or null when there are no batches
 */
export function StudySchedule({
  batches,
  headingLevel
}: Readonly<StudyScheduleProps>) {
  const t = useTranslations('research');
  const locale = useLocale();
  const Heading = headingLevel ?? 'h3';
  if (batches.length === 0) return null;
  return (
    <section className='flex flex-col gap-2'>
      <Heading className='text-sm font-semibold'>
        {t('overview.schedule_heading')}
      </Heading>
      <ol className='flex flex-col gap-1 text-sm'>
        {batches.map((batch, index) => {
          const rowText = `${formatBatchDate(batch.start, locale)} \u2013 ${formatBatchDate(batch.end, locale)}`;
          return (
            <li
              key={`${batch.start}-${batch.end}`}
              data-testid={`schedule-row-${index}`}
            >
              <span className='text-muted-foreground'>{index + 1}</span>{' '}
              <span>{rowText}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
