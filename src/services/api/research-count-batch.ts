import type { Bundle } from 'fhir/r4';
import { submitFhirBundle } from './fhir-bundle';

/** One count search query to pack into a read-only batch. */
export interface CountRequest {
  /** Caller-defined key the total is mapped back onto. */
  key: string;
  /** Relative QuestionnaireResponse `_summary=count` query URL. */
  url: string;
}

/** Per-key outcome of a count batch; `null` marks an unreadable entry. */
export interface CountTotal {
  key: string;
  total: number | null;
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
      request: { method: 'GET', url: request.url }
    }))
  };
}

/**
 * Reads an entry's searchset total, treating a missing total as no matches.
 *
 * @param resource - Response entry resource when the entry carried one.
 * @returns The reported total, or 0 when the searchset matched nothing.
 */
function readTotal(resource: unknown): number {
  if (typeof resource !== 'object' || resource === null) return 0;
  const total = (resource as { total?: unknown }).total;
  return typeof total === 'number' && Number.isFinite(total) ? total : 0;
}

/**
 * Fetches count queries in a single read-only FHIR batch.
 *
 * POSTs one `type: 'batch'` bundle to `/fhir` through the shared bundle
 * submitter and maps per-entry totals back onto the requested keys in
 * order. Entries whose response status is not 200 are reported as absent
 * (`total: null`) instead of throwing.
 *
 * @param requests - Count queries to send, in the order totals are wanted.
 * @returns One `{ key, total }` per request; `total` is `null` when absent.
 * @throws When the response entry count differs from the request count.
 */
export async function fetchCountBatch(
  requests: readonly CountRequest[]
): Promise<CountTotal[]> {
  if (requests.length === 0) return [];

  const response = await submitFhirBundle(buildCountBatch(requests));
  const entries = response.entry ?? [];

  if (entries.length !== requests.length) {
    throw new Error(
      `Count batch entry count mismatch: expected ${requests.length}, received ${entries.length}`
    );
  }

  return requests.map((request, index) => {
    const entry = entries[index];
    const status = entry.response?.status;
    if (status !== '200') return { key: request.key, total: null };
    return { key: request.key, total: readTotal(entry.resource) };
  });
}
