import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createRequestLimiter, type ReleaseSlot } from '../request-limiter';

/** Flushes pending microtasks so queued promises can settle. */
async function flush(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

describe('createRequestLimiter', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('admits five requests per second by default', async () => {
    const limiter = createRequestLimiter({ maxInFlight: 100 });
    const releases: ReleaseSlot[] = [];
    const settled: number[] = [];

    for (let i = 0; i < 6; i += 1) {
      // skipcq: JS-0098 - intentionally unawaited; assertions rely on the settled side effects.
      void limiter.acquire().then(release => {
        settled.push(i);
        releases.push(release);
      });
    }
    await flush();

    // 5 tokens are available immediately; the 6th waits for a 200ms refill.
    expect(settled).toStrictEqual([0, 1, 2, 3, 4]);

    await vi.advanceTimersByTimeAsync(200);
    expect(settled).toStrictEqual([0, 1, 2, 3, 4, 5]);
    releases.forEach(release => release());
  });

  it('keeps at most three requests in flight by default', async () => {
    const limiter = createRequestLimiter();
    const releases: ReleaseSlot[] = [];
    for (let i = 0; i < 3; i += 1) {
      releases.push(await limiter.acquire());
    }

    let fourthAdmitted = false;
    // skipcq: JS-0098 - intentionally unawaited; assertions rely on the settled side effects.
    void limiter.acquire().then(release => {
      fourthAdmitted = true;
      releases.push(release);
    });
    await flush();
    expect(fourthAdmitted).toBe(false);

    // Releasing twice must free a single slot, not two.
    const first = releases[0];
    first();
    first();
    await flush();
    expect(fourthAdmitted).toBe(true);

    let fifthAdmitted = false;
    // skipcq: JS-0098 - intentionally unawaited; assertions rely on the settled side effects.
    void limiter.acquire().then(() => {
      fifthAdmitted = true;
    });
    await flush();
    expect(fifthAdmitted).toBe(false);

    releases.slice(1).forEach(release => release());
    await flush();
    expect(fifthAdmitted).toBe(true);
  });

  it('serves queued callers in FIFO order within a priority', async () => {
    const limiter = createRequestLimiter({ capacity: 10, maxInFlight: 1 });
    const order: string[] = [];
    const pending: ReleaseSlot[] = [];
    const first = await limiter.acquire();

    // skipcq: JS-0098 - intentionally unawaited; assertions rely on the settled side effects.
    void limiter.acquire().then(release => {
      order.push('second');
      pending.push(release);
    });
    // skipcq: JS-0098 - intentionally unawaited; assertions rely on the settled side effects.
    void limiter.acquire().then(release => {
      order.push('third');
      pending.push(release);
    });
    await flush();
    expect(order).toStrictEqual([]);

    first();
    await flush();
    expect(order).toStrictEqual(['second']);

    pending.shift()?.();
    await flush();
    expect(order).toStrictEqual(['second', 'third']);
  });

  it('admits an interactive caller before a queued background caller', async () => {
    const limiter = createRequestLimiter({ capacity: 10, maxInFlight: 1 });
    const order: string[] = [];
    const pending: ReleaseSlot[] = [];
    const first = await limiter.acquire('interactive');

    // skipcq: JS-0098 - intentionally unawaited; assertions rely on the settled side effects.
    void limiter.acquire('background').then(release => {
      order.push('background');
      pending.push(release);
    });
    // skipcq: JS-0098 - intentionally unawaited; assertions rely on the settled side effects.
    void limiter.acquire('interactive').then(release => {
      order.push('interactive');
      pending.push(release);
    });
    await flush();
    expect(order).toStrictEqual([]);

    first();
    await flush();
    expect(order).toStrictEqual(['interactive']);

    pending.shift()?.();
    await flush();
    expect(order).toStrictEqual(['interactive', 'background']);
  });

  it('holds queued callers until the pause window elapses', async () => {
    const limiter = createRequestLimiter({ capacity: 10, maxInFlight: 10 });
    let admitted = false;

    limiter.pause(1000);
    // skipcq: JS-0098 - intentionally unawaited; assertions rely on the settled side effects.
    void limiter.acquire().then(() => {
      admitted = true;
    });
    await flush();
    expect(admitted).toBe(false);

    await vi.advanceTimersByTimeAsync(999);
    expect(admitted).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    expect(admitted).toBe(true);
  });

  it('clamps a pause to the maximum window', async () => {
    const limiter = createRequestLimiter({ capacity: 10, maxInFlight: 10 });
    let admitted = false;

    limiter.pause(60_000);
    // skipcq: JS-0098 - intentionally unawaited; assertions rely on the settled side effects.
    void limiter.acquire().then(() => {
      admitted = true;
    });
    await flush();

    await vi.advanceTimersByTimeAsync(5000);
    expect(admitted).toBe(true);
  });
});
