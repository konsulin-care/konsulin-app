import { resolvePendingOrganizations } from '@/app/research/resolve-pending-organizations';
import type { StudyPartiesFormValues } from '@/app/research/study-parties-schema';
import type { AxiosInstance } from 'axios';
import type { Bundle, BundleEntry, OperationOutcome } from 'fhir/r4';

/** FHIR endpoint accepting transaction bundles. */
const FHIR_BUNDLE_PATH = '/fhir';

/**
 * Tell whether a value is a non-null object record.
 *
 * @param value - The value to inspect.
 * @returns True for object and array values, false for primitives.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * Collect the OperationOutcomes carried by a FHIR response body.
 *
 * Accepts a bare OperationOutcome as well as a transaction-response Bundle
 * whose entries embed OperationOutcome resources.
 *
 * @param data - The response body to inspect.
 * @returns Every OperationOutcome found in the body.
 */
function operationOutcomesFrom(data: unknown): OperationOutcome[] {
  if (!isRecord(data)) return [];
  const outcomes: OperationOutcome[] = [];
  if (data.resourceType === 'OperationOutcome') {
    outcomes.push(data as unknown as OperationOutcome);
  }
  if (Array.isArray(data.entry)) {
    for (const entry of data.entry) {
      if (!isRecord(entry) || !isRecord(entry.resource)) continue;
      if (entry.resource.resourceType === 'OperationOutcome') {
        outcomes.push(entry.resource as unknown as OperationOutcome);
      }
    }
  }
  return outcomes;
}

/**
 * True when a caught error signals a transaction conflict.
 *
 * Blaze answers a failed transaction with HTTP 409 or with an OperationOutcome
 * whose issue code is `conflict`, so both shapes are treated the same.
 *
 * @param error - The caught error, possibly an axios error with a response.
 * @returns Whether the error carries a 409 status or a conflict issue.
 */
function isConflictError(error: unknown): boolean {
  if (!isRecord(error) || !isRecord(error.response)) return false;
  if (error.response.status === 409) return true;
  return operationOutcomesFrom(error.response.data).some(outcome =>
    outcome.issue?.some(issue => issue.code === 'conflict')
  );
}

/**
 * Resolve pending organizations and POST the resulting transaction bundle.
 *
 * Organization entries are placed first so the study entries that follow may
 * reference them through their `urn:uuid` fullUrls.
 *
 * @param API - The authenticated FHIR client.
 * @param parties - The study party form values.
 * @param buildEntries - Builds the non-organization entries from resolved values.
 * @returns Nothing; rejects when the POST fails.
 */
async function postOnce(
  API: AxiosInstance,
  parties: StudyPartiesFormValues,
  buildEntries: (resolved: StudyPartiesFormValues) => BundleEntry[]
): Promise<void> {
  const resolved = await resolvePendingOrganizations(API, parties);
  const bundle: Bundle = {
    resourceType: 'Bundle',
    type: 'transaction',
    entry: [...resolved.entries, ...buildEntries(resolved.values)]
  };
  await API.post(FHIR_BUNDLE_PATH, bundle);
}

/**
 * Post the study transaction bundle, retrying once after a conflict.
 *
 * A conflict means a matched conditional create broke the `urn:uuid`
 * references, so the pending organizations are resolved again and the bundle
 * is rebuilt before the single retry. A second failure is rethrown.
 *
 * @param API - The authenticated FHIR client.
 * @param parties - The study party form values.
 * @param buildEntries - Builds the non-organization entries from resolved values.
 * @returns Nothing when the transaction succeeds.
 */
export async function postStudyTransaction(
  API: AxiosInstance,
  parties: StudyPartiesFormValues,
  buildEntries: (resolved: StudyPartiesFormValues) => BundleEntry[]
): Promise<void> {
  try {
    await postOnce(API, parties, buildEntries);
  } catch (error) {
    if (!isConflictError(error)) throw error;
    await postOnce(API, parties, buildEntries);
  }
}
