import type { RequestPriority } from '@/lib/request-limiter';
import type { Bundle, BundleEntry } from 'fhir/r4';
import type { ApiClient } from '../api';
import { apiRequest } from '../api-request';

/** One count search query to pack into a read-only batch. */
export interface CountRequest {
  /** Caller-defined key the total is mapped back onto. */
  key: string;
  /** Relative QuestionnaireResponse `_summary=count` query URL. */
  url: string;
}

/** Per-key outcome of a count batch. */
export interface CountTotal {
  key: string;
  total: number;
}

/** One failed batch entry reported by {@link CountBatchError}. */
export interface CountBatchFailure {
  /** Position of the failed entry in the request list. */
  index: number;
  /** Response status reported by the batch entry. */
  status: string;
  /** Human-readable diagnostic for the failure. */
  diagnostics: string;
}

/**
 * Error thrown when one or more count batch entries fail.
 *
 * `retryable` is true for transient failures (429, 5xx, or a 200 response
 * without a usable finite total) and false for other non-200 statuses.
 */
export class CountBatchError extends Error {
  readonly retryable: boolean;
  readonly failures: CountBatchFailure[];

  constructor(
    message: string,
    retryable: boolean,
    failures: CountBatchFailure[]
  ) {
    super(message);
    this.name = 'CountBatchError';
    this.retryable = retryable;
    this.failures = failures;
  }
}

/**
 * Normalises a caller count query into a FHIR-relative batch entry URL.
 *
 * Strips a leading `/fhir` (or `fhir`) segment, then guarantees one leading
 * slash so HAPI resolves the path against the FHIR base URL.
 *
 * @param url - Caller-supplied query URL.
 * @returns A single-leading-slash FHIR-relative query URL.
 */
function normaliseEntryUrl(url: string): string {
  const stripped = url.replace(/^\/?fhir(?=\/|\?|$)/, '');
  return stripped.startsWith('/') ? stripped : `/${stripped}`;
}

/**
 * Builds a read-only FHIR batch bundle from count search queries.
 *
 * Each query becomes one GET entry in request order so the batch stays
 * single-resource-type and carries no side effects.
 *
 * @param requests - Count queries to send, in the order totals are wanted.
 * @returns A `type: 'batch'` bundle with one GET entry per request.
 */
function buildCountBatch(requests: readonly CountRequest[]): Bundle {
  return {
    resourceType: 'Bundle',
    type: 'batch',
    entry: requests.map(request => ({
      request: { method: 'GET', url: normaliseEntryUrl(request.url) }
    }))
  };
}

/**
 * Reads an entry's searchset total when it is a finite number.
 *
 * @param resource - Response entry resource when the entry carried one.
 * @returns The reported finite total, or null when absent or non-numeric.
 */
function readTotal(resource: unknown): number | null {
  if (typeof resource !== 'object' || resource === null) return null;
  const total = (resource as { total?: unknown }).total;
  return typeof total === 'number' && Number.isFinite(total) ? total : null;
}

/**
 * Extracts diagnostics from a failed entry's OperationOutcome, if present.
 *
 * @param entry - Failed response entry.
 * @param status - Response status string.
 * @returns The first available diagnostic text or a status-based fallback.
 */
function readDiagnostics(entry: BundleEntry, status: string): string {
  const outcome = entry.resource ?? entry.response?.outcome;
  if (typeof outcome === 'object' && outcome !== null) {
    const issues = (outcome as { issue?: unknown }).issue;
    if (Array.isArray(issues)) {
      for (const issue of issues) {
        const diagnostics = (issue as { diagnostics?: unknown })?.diagnostics;
        if (typeof diagnostics === 'string' && diagnostics.length > 0) {
          return diagnostics;
        }
      }
    }
  }
  return `Count batch entry failed with status ${status}`;
}

/**
 * Fetches count queries in a single read-only FHIR batch.
 *
 * POSTs one `type: 'batch'` bundle to `/fhir` through `apiRequest` and maps
 * per-entry totals back onto the requested keys in order. Non-200 entries,
 * transient failures, and 200 entries without a finite total throw
 * {@link CountBatchError}.
 *
 * @param requests - Count queries to send, in the order totals are wanted.
 * @param priority - Optional limiter queue for the bundle POST.
 * @param client - Optional API client override.
 * @returns One `{ key, total }` per request.
 * @throws {CountBatchError} When any entry fails classification.
 * @throws {Error} When the response entry count differs from the request.
 */
export async function fetchCountBatch(
  requests: readonly CountRequest[],
  priority?: RequestPriority,
  client?: ApiClient
): Promise<CountTotal[]> {
  if (requests.length === 0) return [];

  const response = await apiRequest<Bundle>('POST', '/fhir', {
    body: buildCountBatch(requests),
    priority,
    client
  });
  const entries = response.entry ?? [];

  if (entries.length !== requests.length) {
    throw new Error(
      `Count batch entry count mismatch: expected ${requests.length}, received ${entries.length}`
    );
  }

  const totals: CountTotal[] = [];
  const failures: CountBatchFailure[] = [];
  let retryableFailure = false;

  requests.forEach((request, index) => {
    const entry = entries[index];
    const rawStatus = entry.response?.status;
    const status = rawStatus ?? 'unknown';
    const code = Number.parseInt(rawStatus ?? '', 10);

    if (code === 200) {
      const total = readTotal(entry.resource);
      if (total === null) {
        retryableFailure = true;
        failures.push({
          index,
          status,
          diagnostics: readDiagnostics(entry, status)
        });
        return;
      }
      totals.push({ key: request.key, total });
      return;
    }

    const isRetryable = code === 429 || (code >= 500 && code <= 599);
    if (isRetryable) retryableFailure = true;
    failures.push({
      index,
      status,
      diagnostics: readDiagnostics(entry, status)
    });
  });

  if (failures.length > 0) {
    throw new CountBatchError(
      `Count batch failed for ${failures.length} of ${requests.length} entries`,
      retryableFailure,
      failures
    );
  }

  return totals;
}
