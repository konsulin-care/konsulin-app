'use client';

import { useEffect, useState } from 'react';

/** Result of {@link useCountdown}. */
export interface CountdownState {
  /** Remaining milliseconds, or `null` before mount and without a deadline. */
  remainingMs: number | null;
  /** Zero-padded `HH:MM:SS` label, `--:--:--` when unknown. */
  label: string;
  /** `true` once the deadline has been reached. */
  expired: boolean;
}

const PLACEHOLDER_LABEL = '--:--:--';
const EXPIRED_LABEL = '00:00:00';
const TICK_INTERVAL_MS = 1000;
/** Cleanup returned when the effect starts no ticker. */
const NOOP_CLEANUP = (): void => undefined;

/** Zero-pad a non-negative number to two digits. */
function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** Format milliseconds as zero-padded `HH:MM:SS` (hours may exceed 23). */
function formatDuration(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Count down to an absolute deadline, recomputing from `Date.now()` each tick
 * so the label never drifts. The interval stops once the deadline is reached.
 *
 * @param deadline - Absolute timestamp in milliseconds, or `null` when unknown.
 * @returns The remaining time, its `HH:MM:SS` label and expiry flag.
 */
export function useCountdown(deadline: number | null): CountdownState {
  const [remainingMs, setRemainingMs] = useState<number | null>(null);

  useEffect(() => {
    if (deadline === null) {
      setRemainingMs(null);
      return NOOP_CLEANUP;
    }

    /** Recompute the remaining time from the clock, clamped at zero. */
    const readRemaining = (): number => Math.max(0, deadline - Date.now());

    setRemainingMs(readRemaining());

    const timer = setInterval(() => {
      const next = readRemaining();
      setRemainingMs(next);
      if (next <= 0) clearInterval(timer);
    }, TICK_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [deadline]);

  if (remainingMs === null) {
    return { remainingMs: null, label: PLACEHOLDER_LABEL, expired: false };
  }

  const expired = remainingMs <= 0;
  return {
    remainingMs,
    label: expired ? EXPIRED_LABEL : formatDuration(remainingMs),
    expired
  };
}
