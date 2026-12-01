/* eslint-disable @typescript-eslint/no-floating-promises */
import {
  dbDelete,
  dbGetAll,
  dbGetAllKeys,
  dbSet,
  STORES,
  type PendingSubmission
} from '@/lib/indexeddb';
import { ownerOf, type ReplayIdentity } from '@/lib/submission-owner';
import { errorStatus } from '@/lib/submission-replay';

/** Background Sync tag used to trigger a replay when connectivity returns. */
export const SYNC_TAG = 'replay-pending';

/** Message the service worker broadcasts when a sync event fires. */
export const SYNC_REPLAY_MESSAGE = 'SYNC_REPLAY';

/** Minimal SyncManager surface used to request a background replay. */
type SyncManagerLike = {
  register(tag: string): Promise<void>;
};

/** Minimal Web Locks surface used to serialize replay across tabs. */
type LockManagerLike = {
  request(
    name: string,
    options: { ifAvailable: boolean },
    callback: (lock: unknown) => Promise<void>
  ): Promise<void>;
};

/** Name of the lock that guards a queue replay. */
const REPLAY_LOCK = 'konsulin-replay';

/** Owner key of guest items that still need an anonymous session binding. */
const UNBOUND_GUEST_OWNER = 'guest:unbound';

/** Number of failed attempts before an item is parked for manual review. */
const MAX_ATTEMPTS = 8;

/** Shared replay promise used when the Web Locks API is unavailable. */
let replayInFlight: Promise<void> | null = null;

/** Handlers replay a queued payload and reject when it still cannot be sent. */
type SubmissionHandler = (payload: unknown) => Promise<void>;

const handlers = new Map<string, SubmissionHandler>();

/** Generates a unique id for a queued submission, timestamped with createdAt. */
function generateId(createdAt: number): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  // Fallback for engines without crypto.randomUUID: CSPRNG segment.
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.getRandomValues === 'function'
  ) {
    const buffer = crypto.getRandomValues(new Uint32Array(2));
    return `pending-${createdAt}-${buffer[0].toString(36)}${buffer[1].toString(36)}`;
  }
  return `pending-${createdAt}`;
}

/** Optional metadata stored with a queued submission. */
export interface EnqueueOptions {
  ownerId?: string;
  label?: string;
}

/**
 * Requests persistent storage when the queue was previously empty.
 * Best effort only: a rejected or unsupported request must not fail the
 * enqueue itself.
 */
async function requestPersistence(): Promise<void> {
  try {
    await navigator.storage?.persist?.();
  } catch {
    // Persistence is an optimization; ignore failures.
  }
}

/**
 * Stores a submission that failed to send so it can be replayed later.
 * Also registers a background sync tag where supported (best effort) and
 * asks for persistent storage when the queue was empty before this entry.
 *
 * @param kind - Submission kind used to route the replay handler.
 * @param payload - Fully prepared payload to send on replay.
 * @param options - Optional owner key and display label for the queue item.
 * @returns The stored pending submission.
 */
export async function enqueueSubmission(
  kind: string,
  payload: unknown,
  options: EnqueueOptions = {}
): Promise<PendingSubmission> {
  const { ownerId = '', label } = options;
  const createdAt = Date.now();
  const existingKeys = await dbGetAllKeys(STORES.pendingSubmissions);
  const wasEmpty = existingKeys.length === 0;
  const entry: PendingSubmission = {
    id: generateId(createdAt),
    ownerId,
    kind,
    payload,
    createdAt,
    attempts: 0
  };
  if (label !== undefined) entry.label = label;
  await dbSet(STORES.pendingSubmissions, entry);
  if (wasEmpty) await requestPersistence();
  registerBackgroundSync();
  return entry;
}

/** Removes a queued submission by id. */
export async function removeSubmission(id: string): Promise<void> {
  await dbDelete(STORES.pendingSubmissions, id);
}

/** Lists all queued submissions. */
export function listPendingSubmissions(): Promise<PendingSubmission[]> {
  return dbGetAll<PendingSubmission>(STORES.pendingSubmissions);
}

/** Returns the number of queued submissions. */
export async function pendingCount(): Promise<number> {
  const keys = await dbGetAllKeys(STORES.pendingSubmissions);
  return keys.length;
}

/** Registers the replay handler used for a submission kind. */
export function registerSubmissionHandler(
  kind: string,
  handler: SubmissionHandler
): void {
  handlers.set(kind, handler);
}

/** Returns the Web Locks manager, or null when the API is unavailable. */
function getLockManager(): LockManagerLike | null {
  if (typeof navigator === 'undefined') return null;
  const locks = (navigator as Navigator & { locks?: LockManagerLike }).locks;
  if (!locks || typeof locks.request !== 'function') return null;
  return locks;
}

/**
 * Decides whether an item belongs to the identity performing the replay.
 * Unbound guest items are only visible to a guest session; every other item
 * must match the identity owner key exactly.
 */
function ownsItem(item: PendingSubmission, identity: ReplayIdentity): boolean {
  const ownerKey = ownerOf(item);
  if (ownerKey === UNBOUND_GUEST_OWNER) return identity.isGuest;
  return ownerKey === identity.ownerKey;
}

/** Returns the human-readable message of a thrown value. */
function errorMessageOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'unknown error';
}

/** True when a status means the request was rejected as unauthenticated. */
function isAuthRejection(status: number | undefined): boolean {
  return status === 401 || status === 403;
}

/** True when a status is a client error that should be parked for review. */
function isParkableStatus(status: number | undefined): status is number {
  return (
    status !== undefined &&
    status >= 400 &&
    status < 500 &&
    !isAuthRejection(status)
  );
}

/**
 * Builds the queue entry to store after a failed replay attempt.
 * Network errors and 5xx responses retry with a higher attempt count, while
 * 401/403 responses keep the count unchanged. Other 4xx responses are parked
 * for manual review with their status and message recorded.
 */
function failedEntry(
  item: PendingSubmission,
  error: unknown,
  attemptedAt: number
): PendingSubmission {
  const status = errorStatus(error);
  const attempts = isAuthRejection(status) ? item.attempts : item.attempts + 1;
  const next: PendingSubmission = {
    ...item,
    attempts,
    status: 'waiting',
    lastAttemptAt: attemptedAt
  };
  if (isParkableStatus(status)) {
    next.status = 'parked';
    next.lastError = { status, message: errorMessageOf(error) };
    return next;
  }
  if (attempts >= MAX_ATTEMPTS) {
    next.status = 'parked';
    next.lastError = { status, message: 'max-attempts' };
  }
  return next;
}

/**
 * Replays one queue item through its registered handler.
 * Successful submissions are removed; failed ones are stored with their
 * updated attempt count and review status. Items without a handler are left
 * untouched.
 *
 * @param item - The pending submission to replay.
 */
async function replayItem(item: PendingSubmission): Promise<void> {
  const handler = handlers.get(item.kind);
  if (!handler) return;
  try {
    await handler(item.payload);
    await removeSubmission(item.id);
  } catch (error) {
    console.warn('[submission-queue] replay failed for', item.id, error);
    await dbSet(
      STORES.pendingSubmissions,
      failedEntry(item, error, Date.now())
    );
  }
}

/**
 * Drains the queue once: replays every waiting item through its registered
 * handler. Parked items await manual review and are never auto-replayed.
 * Items owned by another identity are left untouched. Unknown kinds are
 * skipped.
 */
async function drainQueue(identity: ReplayIdentity): Promise<void> {
  const items = await listPendingSubmissions();
  for (const item of items) {
    if (item.status === 'parked') continue;
    if (!ownsItem(item, identity)) continue;
    // Replay stays sequential to preserve submission order and avoid flooding the backend.
    await replayItem(item); // NOSONAR
  }
}

/**
 * Lists the queued submissions owned by the given identity.
 *
 * @param ownerKey - Owner key of the current identity.
 * @param isGuest - Whether the current identity is a guest session.
 * @returns The queued submissions visible to that identity.
 */
export async function listOwnedSubmissions(
  ownerKey: string,
  isGuest: boolean
): Promise<PendingSubmission[]> {
  const items = await listPendingSubmissions();
  const identity: ReplayIdentity = { ownerKey, isGuest };
  return items.filter(item => ownsItem(item, identity));
}

/**
 * Resets a parked submission to waiting and replays only that item.
 *
 * @param id - Id of the queued submission to retry.
 * @param identity - Optional identity used to reject cross-owner retries.
 */
export async function retrySubmission(
  id: string,
  identity?: ReplayIdentity
): Promise<void> {
  const items = await listPendingSubmissions();
  const item = items.find(candidate => candidate.id === id);
  if (!item) return;
  if (identity && !ownsItem(item, identity)) return;

  const reset: PendingSubmission = {
    ...item,
    attempts: 0,
    status: 'waiting'
  };
  delete reset.lastError;
  await dbSet(STORES.pendingSubmissions, reset);
  await replayItem(reset);
}

/**
 * Replays all queued submissions through their registered handlers.
 * Serialized across tabs with the Web Locks API (`ifAvailable`), falling
 * back to a shared module-level promise when the API is unavailable.
 * Returns without sending when another tab already holds the lock, or when
 * no identity is supplied (auth still loading or an outdated caller).
 *
 * @param identity - Owner key and guest flag scoping which items are sent.
 */
export async function replayPendingSubmissions(
  identity?: ReplayIdentity
): Promise<void> {
  if (!identity) return;
  const locks = getLockManager();
  if (locks) {
    await locks.request(REPLAY_LOCK, { ifAvailable: true }, async lock => {
      if (!lock) return;
      await drainQueue(identity);
    });
    return;
  }

  if (replayInFlight !== null) {
    await replayInFlight;
    return;
  }

  const run = drainQueue(identity).finally(() => {
    replayInFlight = null;
  });
  replayInFlight = run;
  await run;
}

/**
 * Requests a background sync replay where SyncManager is supported.
 * Silently no-ops on browsers without it (e.g. iOS Safari).
 */
export async function registerBackgroundSync(): Promise<void> {
  try {
    if (
      typeof navigator === 'undefined' ||
      !navigator.serviceWorker ||
      !('serviceWorker' in navigator)
    ) {
      return;
    }
    const registration = await navigator.serviceWorker.ready;
    if (!('sync' in registration)) return;
    const withSync = registration as unknown as { sync: SyncManagerLike };
    await withSync.sync.register(SYNC_TAG);
  } catch {
    // Best effort only — the online event and page-load replay are the baseline.
  }
}

/**
 * Listens for SYNC_REPLAY messages from the service worker and replays
 * the queue for the identity returned at message time. Returns an
 * unsubscribe function.
 *
 * @param getIdentity - Supplies the current replay identity, or null while
 * auth is still loading so the replay is skipped. Defaults to null so
 * callers that have not wired auth yet simply skip the replay.
 */
export function listenForSyncReplay(
  getIdentity: () => ReplayIdentity | null = () => null
): () => void {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker) {
    return () => {
      // No service worker available — nothing to unsubscribe.
    };
  }

  /** Replays the queue when the service worker broadcasts a sync message. */
  const onMessage = (event: MessageEvent): void => {
    const data = event.data as { type?: string } | null;
    if (data?.type !== SYNC_REPLAY_MESSAGE) return;
    const identity = getIdentity();
    if (!identity) return;
    replayPendingSubmissions(identity);
  };
  navigator.serviceWorker.addEventListener('message', onMessage);
  return () => {
    navigator.serviceWorker.removeEventListener('message', onMessage);
  };
}
