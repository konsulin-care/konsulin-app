import { format, isValid, parseISO } from 'date-fns';
import { enUS } from 'date-fns/locale/en-US';
import { id } from 'date-fns/locale/id';

import type { Locale } from '@/lib/locale';

/**
 * Format an ISO date as a short, locale-aware batch label.
 *
 * An empty or unparseable date yields an empty string instead of throwing, so
 * a draft batch that has no dates yet can be rendered safely.
 *
 * @param isoDate ISO 8601 date string, e.g. `2026-12-01`.
 * @param locale Active UI locale; `id` uses Indonesian month names.
 * @returns Date formatted as `d MMM yyyy` in the requested locale, or '' when
 * the input is empty or not a valid date.
 */
export function formatBatchDate(isoDate: string, locale: Locale): string {
  const parsed = parseISO(isoDate);
  if (!isValid(parsed)) return '';
  return format(parsed, 'd MMM yyyy', {
    locale: locale === 'id' ? id : enUS
  });
}
