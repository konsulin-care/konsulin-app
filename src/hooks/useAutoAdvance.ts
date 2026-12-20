'use client';

import { useEffect, useRef } from 'react';

/** Settle delay after which a fully answered form advances automatically. */
export const AUTO_ADVANCE_DELAY_MS = 600;

interface UseAutoAdvanceOptions {
  /** Whether advancing is currently allowed (all gates pass). */
  ready: boolean;
  /** Latch key; a change re-arms the one-shot. */
  resetKey: string;
  /** Called once per resetKey after `ready` stays true for the delay. */
  onAdvance: () => void;
}

/**
 * Fires `onAdvance` once per `resetKey` after `ready` has stayed true for
 * `AUTO_ADVANCE_DELAY_MS`. Turning `ready` false before the delay elapses
 * cancels the pending advance; changing `resetKey` re-arms the latch.
 *
 * @param options - Gate, latch key, and callback.
 */
export function useAutoAdvance({
  ready,
  resetKey,
  onAdvance
}: UseAutoAdvanceOptions): void {
  const onAdvanceRef = useRef(onAdvance);
  const firedKeyRef = useRef<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    onAdvanceRef.current = onAdvance;
  }, [onAdvance]);

  useEffect(() => {
    firedKeyRef.current = null;
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, [resetKey]);

  useEffect(() => {
    if (ready && firedKeyRef.current !== resetKey) {
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        firedKeyRef.current = resetKey;
        onAdvanceRef.current();
      }, AUTO_ADVANCE_DELAY_MS);
    }
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [ready, resetKey]);
}
