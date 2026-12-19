import type { Locale } from '@/lib/locale';

import { formatBatchDate } from './format-batch-date';

/** Seconds in one minute, hour and day, used for bucketing relative labels. */
const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Age from which a timestamp falls back to an absolute short date. */
const ABSOLUTE_AFTER = 7 * DAY;

/** Locale-specific phrases that wrap the compact numeric unit. */
const LABELS: Record<
  Locale,
  { justNow: string; ago: (unit: string) => string }
> = {
  en: { justNow: 'just now', ago: unit => `${unit} ago` },
  id: { justNow: 'baru saja', ago: unit => `${unit} lalu` }
};

/**
 * Formats a timestamp as a compact relative label, falling back to a short
 * absolute date once it is a week old or older.
 *
 * @param isoDate - ISO 8601 timestamp of the post or update.
 * @param locale - Active UI locale.
 * @param now - Reference instant, defaults to the current time.
 * @returns A relative label such as `5m ago`, or '' when the input is empty
 * or unparseable.
 */
export function formatRelativeTime(
  isoDate: string,
  locale: Locale,
  now: Date = new Date()
): string {
  const parsed = new Date(isoDate);
  if (isoDate.trim() === '' || Number.isNaN(parsed.getTime())) return '';

  const seconds = Math.max(
    0,
    Math.floor((now.getTime() - parsed.getTime()) / 1000)
  );
  if (seconds >= ABSOLUTE_AFTER) return formatBatchDate(isoDate, locale);

  const labels = LABELS[locale];
  if (seconds < MINUTE) return labels.justNow;
  if (seconds < HOUR) return labels.ago(`${Math.floor(seconds / MINUTE)}m`);
  if (seconds < DAY) return labels.ago(`${Math.floor(seconds / HOUR)}h`);
  return labels.ago(`${Math.floor(seconds / DAY)}d`);
}
