import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTO_ADVANCE_DELAY_MS, useAutoAdvance } from '../useAutoAdvance';

describe('useAutoAdvance', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('waits the full settle delay before calling onAdvance once', () => {
    const onAdvance = vi.fn();
    renderHook(() =>
      useAutoAdvance({ ready: true, resetKey: 'q-1', onAdvance })
    );

    act(() => {
      vi.advanceTimersByTime(AUTO_ADVANCE_DELAY_MS - 1);
    });
    expect(onAdvance).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onAdvance).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(AUTO_ADVANCE_DELAY_MS * 2);
    });
    expect(onAdvance).toHaveBeenCalledTimes(1);
  });

  it('does not call onAdvance when ready turns false before the delay elapses', () => {
    const onAdvance = vi.fn();
    const { rerender } = renderHook(
      ({ ready }: { ready: boolean }) =>
        useAutoAdvance({ ready, resetKey: 'q-1', onAdvance }),
      { initialProps: { ready: true } }
    );

    act(() => {
      vi.advanceTimersByTime(AUTO_ADVANCE_DELAY_MS / 2);
    });
    rerender({ ready: false });
    act(() => {
      vi.advanceTimersByTime(AUTO_ADVANCE_DELAY_MS * 2);
    });
    expect(onAdvance).not.toHaveBeenCalled();
  });

  it('fires at most once per resetKey and re-arms when resetKey changes', () => {
    const onAdvance = vi.fn();
    const { rerender } = renderHook(
      ({ resetKey }: { resetKey: string }) =>
        useAutoAdvance({ ready: true, resetKey, onAdvance }),
      { initialProps: { resetKey: 'q-1' } }
    );

    act(() => {
      vi.advanceTimersByTime(AUTO_ADVANCE_DELAY_MS);
    });
    expect(onAdvance).toHaveBeenCalledTimes(1);

    rerender({ resetKey: 'q-1' });
    act(() => {
      vi.advanceTimersByTime(AUTO_ADVANCE_DELAY_MS * 2);
    });
    expect(onAdvance).toHaveBeenCalledTimes(1);

    rerender({ resetKey: 'q-2' });
    act(() => {
      vi.advanceTimersByTime(AUTO_ADVANCE_DELAY_MS);
    });
    expect(onAdvance).toHaveBeenCalledTimes(2);
  });
});
