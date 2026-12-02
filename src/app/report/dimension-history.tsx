'use client';

import { useTranslations } from '@/i18n';
import {
  trendDirection,
  type TrendDirection,
  type TrendRow
} from '@/utils/fhir/report';

/** Neutral glyph per trend direction; arrows only, no valence. */
const DIRECTION_GLYPH = {
  up: '▲',
  down: '▼',
  same: '='
} as const satisfies Record<TrendDirection, string>;

/** i18n key per trend direction for the delta marker's aria-label. */
const DIRECTION_LABEL_KEY = {
  up: 'report.trend_up',
  down: 'report.trend_down',
  same: 'report.trend_same'
} as const satisfies Record<TrendDirection, string>;

/** Union of dimension names across rows, in first-seen order. */
function dimensionNames(rows: readonly TrendRow[]): string[] {
  const names: string[] = [];
  for (const row of rows) {
    for (const dimension of row.dimensions) {
      if (!names.includes(dimension.name)) names.push(dimension.name);
    }
  }
  return names;
}

/**
 * Dimension by batch history table: one column per batch, one row per
 * dimension, each cell showing `raw/reference` plus a neutral delta glyph
 * against the previous batch.
 *
 * @param props - The trend rows, in chronological batch order.
 * @returns The horizontally scrollable history table.
 */
export function DimensionHistory({
  rows
}: Readonly<{ rows: readonly TrendRow[] }>) {
  const t = useTranslations('common');
  const names = dimensionNames(rows);

  return (
    <div className='overflow-x-auto'>
      <table data-testid='dimension-history' className='w-full text-xs'>
        <caption className='sr-only'>{t('report.score_history')}</caption>
        <thead>
          <tr>
            <th scope='col' className='bg-card sticky left-0' />
            {rows.map(row => (
              <th
                key={row.batchId}
                scope='col'
                className='text-muted-foreground px-2 py-1 text-left whitespace-nowrap'
              >
                {row.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {names.map(name => (
            <tr key={name}>
              <th
                scope='row'
                className='text-charcoal-700 bg-card sticky left-0 px-2 py-1 text-left font-bold'
              >
                {name}
              </th>
              {rows.map((row, index) => {
                const current = row.dimensions.find(item => item.name === name);
                const previous =
                  index > 0
                    ? rows[index - 1]?.dimensions.find(
                        item => item.name === name
                      )
                    : undefined;
                const direction =
                  current && previous
                    ? trendDirection(previous.raw, current.raw)
                    : null;
                return (
                  <td
                    key={row.batchId}
                    className='text-muted-foreground px-2 py-1 whitespace-nowrap'
                  >
                    <span data-testid='history-value'>
                      {current ? `${current.raw}/${current.reference}` : '—'}
                    </span>
                    {direction && (
                      <span
                        data-testid='history-delta'
                        data-direction={direction}
                        role='img'
                        aria-label={t(DIRECTION_LABEL_KEY[direction])}
                        className='text-muted-foreground ml-1'
                      >
                        {DIRECTION_GLYPH[direction]}
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
