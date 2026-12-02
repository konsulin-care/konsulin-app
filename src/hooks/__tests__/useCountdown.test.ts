import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCountdown } from '../useCountdown';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
  vi.setSystemTime(new Date('2024-01-01T00:00:00.000Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useCountdown', () => {
  it('shows remaining time as HH:MM:SS and decreases by one second per tick', () => {
    const deadline = Date.now() + 65_000;
    const { result } = renderHook(() => useCountdown(deadline));

    expect(result.current.label).toBe('00:01:05');
    expect(result.current.expired).toBe(false);
    expect(result.current.remainingMs).toBe(65_000);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.label).toBe('00:01:04');

    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(result.current.label).toBe('00:01:00');
    expect(result.current.expired).toBe(false);
  });

  it('supports hour values of 24 and above', () => {
    const deadline = Date.now() + 24 * 3600 * 1000 + 1000;
    const { result } = renderHook(() => useCountdown(deadline));

    expect(result.current.label).toBe('24:00:01');
  });

  it('reports 00:00:00 and expired once the deadline passes, then stops', () => {
    const deadline = Date.now() + 2000;
    const { result } = renderHook(() => useCountdown(deadline));

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(result.current.label).toBe('00:00:00');
    expect(result.current.expired).toBe(true);
    expect(result.current.remainingMs).toBe(0);

    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(result.current.label).toBe('00:00:00');
    expect(result.current.expired).toBe(true);
  });

  it('starts expired immediately when the deadline is already past', () => {
    const deadline = Date.now() - 1000;
    const { result } = renderHook(() => useCountdown(deadline));

    expect(result.current.label).toBe('00:00:00');
    expect(result.current.expired).toBe(true);
    expect(result.current.remainingMs).toBe(0);
  });

  it('yields --:--:-- and not expired for a null deadline', () => {
    const { result } = renderHook(() => useCountdown(null));

    expect(result.current.label).toBe('--:--:--');
    expect(result.current.expired).toBe(false);
    expect(result.current.remainingMs).toBeNull();
  });

  it('restarts the countdown when the deadline changes', () => {
    const first = Date.now() + 10_000;
    const { result, rerender } = renderHook(
      ({ deadline }: { deadline: number }) => useCountdown(deadline),
      { initialProps: { deadline: first } }
    );
    expect(result.current.label).toBe('00:00:10');

    rerender({ deadline: first + 5000 });
    expect(result.current.label).toBe('00:00:15');
  });
});
