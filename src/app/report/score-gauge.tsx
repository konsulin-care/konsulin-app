'use client';

import type { CSSProperties } from 'react';

/** A coloured-free score band: id, inclusive lower bound, exclusive upper bound. */
export interface GaugeBand {
  id: string;
  min: number;
  max: number;
  label?: string;
}

/** Height class per gauge size. */
const TRACK_HEIGHT = {
  sm: 'h-2',
  md: 'h-3'
} as const;

/** Clamps a number into the 0..1 range. */
function clampFraction(fraction: number): number {
  if (Number.isNaN(fraction)) return 0;
  return Math.min(1, Math.max(0, fraction));
}

/** Formats a 0..1 fraction as a CSS percentage string. */
function percentOf(fraction: number): string {
  const pct = Math.round(fraction * 10_000) / 100;
  return `${pct}%`;
}

/** Style for a gauge segment occupying the given fraction of the track. */
function segmentStyle(fraction: number): CSSProperties {
  return { width: percentOf(fraction) };
}

/** Style for the fill, carrying the `--fill` custom property the keyframe reads. */
function fillStyle(percent: string): CSSProperties & Record<'--fill', string> {
  return { '--fill': percent, width: percent };
}

/**
 * Renders a horizontal score gauge with an animated fill and optional bands.
 *
 * @param props - Gauge value, domain bounds, optional bands, active band id and size.
 * @returns A track with the fill and, when bands are given, one segment per band.
 */
export function ScoreGauge({
  value,
  min,
  max,
  bands,
  activeBandId,
  size = 'md'
}: Readonly<{
  value: number;
  min: number;
  max: number;
  bands?: GaugeBand[];
  activeBandId?: string;
  size?: 'sm' | 'md';
}>) {
  const span = max - min;
  const fraction = clampFraction(span > 0 ? (value - min) / span : 0);
  const percent = percentOf(fraction);
  const hasBands = bands !== undefined && bands.length > 0;
  const showLabels = hasBands && bands.some(band => band.label !== undefined);

  return (
    <div data-testid='score-gauge' className='w-full'>
      <div
        className={`bg-muted relative w-full overflow-hidden rounded-full ${TRACK_HEIGHT[size]}`}
      >
        {hasBands && (
          <div className='flex h-full w-full'>
            {bands.map((band, index) => {
              const bandFraction =
                span > 0 ? clampFraction((band.max - band.min) / span) : 0;
              const isActive = band.id === activeBandId;
              const isLast = index === bands.length - 1;
              return (
                <div
                  key={band.id}
                  data-testid='score-gauge-band'
                  data-band-id={band.id}
                  data-active={isActive ? 'true' : 'false'}
                  className={isLast ? 'h-full' : 'border-card h-full border-r'}
                  style={segmentStyle(bandFraction)}
                />
              );
            })}
          </div>
        )}
        <div
          data-testid='score-gauge-fill'
          data-fraction={String(fraction)}
          className='bg-charcoal-400 animate-gauge-fill absolute inset-y-0 left-0 motion-reduce:animate-none'
          style={fillStyle(percent)}
        />
      </div>
      {showLabels && (
        <div className='mt-1 flex w-full'>
          {bands.map(band => {
            const bandFraction =
              span > 0 ? clampFraction((band.max - band.min) / span) : 0;
            const isActive = band.id === activeBandId;
            return (
              <div key={band.id} style={segmentStyle(bandFraction)}>
                {band.label && (
                  <span
                    className={`text-muted-foreground block px-1 text-xs ${
                      isActive ? 'font-bold' : 'hidden md:block'
                    }`}
                  >
                    {band.label}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
