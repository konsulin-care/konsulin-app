'use client';

import { cn } from '@/lib/utils';

interface ISparkBarsProps {
  /** Values in reading order; one bar is drawn per entry. */
  values: number[];
  /** Extra classes applied to the track container. */
  className?: string;
  /** Extra classes applied to each bar. */
  barClassName?: string;
}

/**
 * Renders a dependency-free bar chart where each bar height is scaled against
 * the largest supplied value. The chart is decorative: it is hidden from
 * assistive technology because the surrounding card carries the meaning.
 *
 * @param props - Values to plot plus optional styling hooks.
 * @returns The bar track, or an empty track when every value is zero.
 */
export default function SparkBars({
  values,
  className,
  barClassName
}: ISparkBarsProps) {
  let max = 0;
  for (const value of values) {
    max = Math.max(value, max);
  }

  const bars: { key: string; heightPercent: number }[] = [];
  for (const value of values) {
    const safeValue = Math.max(value, 0);
    const heightPercent = max > 0 ? (safeValue / max) * 100 : 0;
    bars.push({ key: `${bars.length}-${safeValue}`, heightPercent });
  }

  return (
    <div
      data-testid='spark-bars'
      aria-hidden='true'
      role='presentation'
      className={cn('flex h-8 w-full items-end gap-1', className)}
    >
      {max > 0
        ? bars.map(bar => (
            <div
              key={bar.key}
              data-testid='spark-bar'
              className={cn(
                'flex-1 rounded-sm bg-current opacity-70',
                barClassName
              )}
              style={{ height: `${bar.heightPercent}%` }}
            />
          ))
        : null}
    </div>
  );
}
