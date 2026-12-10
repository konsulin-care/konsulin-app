/** Token bucket capacity: how many requests may start in a burst. */
export const RATE_LIMIT_CAPACITY = 5;

/** Sustained request rate per second once the burst budget is spent. */
export const RATE_LIMIT_PER_SECOND = 5;

/** Maximum number of requests allowed to be in flight at the same time. */
export const MAX_IN_FLIGHT = 3;

/** Longest a 429 cooldown may hold the queue, in milliseconds. */
export const MAX_PAUSE_MS = 5000;

/**
 * Queue a caller belongs to. Interactive requests (a tap, a submit) are
 * admitted before background ones (aggregate counts), so an analytics burst
 * never delays something a person is waiting for.
 */
export type RequestPriority = 'interactive' | 'background';

/** Overrides for {@link createRequestLimiter}, mainly used in tests. */
export interface RequestLimiterOptions {
  /** Burst size. Defaults to {@link RATE_LIMIT_CAPACITY}. */
  capacity?: number;
  /** Sustained rate per second. Defaults to {@link RATE_LIMIT_PER_SECOND}. */
  perSecond?: number;
  /** Concurrent request ceiling. Defaults to {@link MAX_IN_FLIGHT}. */
  maxInFlight?: number;
  /** Clock in milliseconds. Defaults to `Date.now`. */
  now?: () => number;
}

/** Release function returned by {@link RequestLimiter.acquire}. Idempotent. */
export type ReleaseSlot = () => void;

/** Gate that queues callers until both a token and a slot are available. */
export interface RequestLimiter {
  /**
   * Waits for a token and an in-flight slot.
   *
   * @param priority - Queue to join; interactive is served before background.
   * @returns A promise resolving to the release function for the slot.
   */
  acquire(priority?: RequestPriority): Promise<ReleaseSlot>;

  /**
   * Stops admitting callers for a cooldown window.
   *
   * Called when the backend answers 429 so the whole queue waits out the
   * rate-limit window instead of each request retrying on its own.
   *
   * @param ms - Requested pause in milliseconds, clamped to {@link MAX_PAUSE_MS}.
   */
  pause(ms: number): void;
}

/** A queued caller waiting for a token and a slot. */
interface Waiter {
  resolve: (release: ReleaseSlot) => void;
}

/**
 * Creates a request limiter combining a token bucket with an in-flight cap,
 * two priority queues and a 429 cooldown.
 *
 * A caller is admitted only when a token is available, fewer than `maxInFlight`
 * requests are outstanding and no pause is active. Interactive waiters are
 * served before background ones and FIFO within each queue, so a burst is
 * spread out instead of being rejected by the server's own rate limiter.
 *
 * @param options - Optional capacity, rate, concurrency and clock overrides.
 * @returns A limiter whose `acquire` resolves to an idempotent release.
 */
export function createRequestLimiter(
  options: RequestLimiterOptions = {}
): RequestLimiter {
  const capacity = options.capacity ?? RATE_LIMIT_CAPACITY;
  const perSecond = options.perSecond ?? RATE_LIMIT_PER_SECOND;
  const maxInFlight = options.maxInFlight ?? MAX_IN_FLIGHT;
  const now = options.now ?? (() => Date.now());

  const queues: Record<RequestPriority, Waiter[]> = {
    interactive: [],
    background: []
  };
  let tokens = capacity;
  let lastRefill = now();
  let inFlight = 0;
  let pausedUntil = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  /** Tops the bucket up for the time elapsed since the last refill. */
  const refill = (): void => {
    const current = now();
    const elapsed = current - lastRefill;
    if (elapsed <= 0) return;
    tokens = Math.min(capacity, tokens + (elapsed / 1000) * perSecond);
    lastRefill = current;
  };

  /** Milliseconds until the next token becomes available. */
  const msUntilNextToken = (): number => {
    if (tokens >= 1) return 0;
    return Math.ceil(((1 - tokens) / perSecond) * 1000);
  };

  /** Number of callers still waiting for a slot. */
  const waiting = (): number =>
    queues.interactive.length + queues.background.length;

  /** Next waiter to admit: interactive first, FIFO within each queue. */
  const nextWaiter = (): Waiter | undefined =>
    queues.interactive.shift() ?? queues.background.shift();

  /** Admitted callers get a function that frees exactly one slot. */
  const grant = (): ReleaseSlot => {
    inFlight += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      inFlight -= 1;
      drain();
    };
  };

  /** Replaces the single pending wake-up timer. */
  const scheduleWake = (delayMs: number): void => {
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      drain();
    }, delayMs);
  };

  /**
   * Admits as many queued waiters as tokens and slots allow, then schedules a
   * single wake-up for the next token or the end of an active pause. Releases
   * trigger the same drain, so no timer is needed while the in-flight cap is
   * the binding constraint.
   */
  function drain(): void {
    refill();

    const pauseLeft = pausedUntil - now();
    if (pauseLeft > 0) {
      scheduleWake(pauseLeft);
      return;
    }

    // skipcq: JS-0092 - inFlight is mutated inside grant() and maxInFlight is configuration, so both are false positives here.
    while (waiting() > 0 && inFlight < maxInFlight && tokens >= 1) {
      const waiter = nextWaiter();
      if (!waiter) break;
      tokens -= 1;
      waiter.resolve(grant());
    }

    if (waiting() > 0 && inFlight < maxInFlight) {
      scheduleWake(msUntilNextToken());
    } else if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  return {
    acquire: (priority: RequestPriority = 'interactive') =>
      new Promise<ReleaseSlot>(resolve => {
        queues[priority].push({ resolve });
        drain();
      }),
    pause: (ms: number) => {
      const clamped = Math.min(Math.max(ms, 0), MAX_PAUSE_MS);
      pausedUntil = Math.max(pausedUntil, now() + clamped);
      drain();
    }
  };
}

/**
 * Process-wide limiter shared by every axios instance, so parallel caches and
 * ad-hoc fetches cannot combine into a burst the backend rejects with 429.
 */
export const requestLimiter: RequestLimiter = createRequestLimiter();
