import { resolvePendingOrganizations } from '@/app/research/resolve-pending-organizations';
import type { StudyPartiesFormValues } from '@/app/research/study-parties-schema';
import type { ApiClient } from '@/services/api';
import { apiRequest } from '@/services/api-request';
import type { Bundle, BundleEntry } from 'fhir/r4';

/** FHIR endpoint accepting transaction bundles. */
const FHIR_BUNDLE_PATH = '/fhir';

/**
 * Resolve pending organizations and POST the study transaction bundle once.
 *
 * Pending organizations are stored through the backend first, so the entries
 * only reference real `Organization/<id>` resources. The bundle carries no
 * Organization entries and a failed post is not retried.
 *
 * @param parties - The study party form values.
 * @param buildEntries - Builds the bundle entries from the resolved values.
 * @param onResolved - Called with the resolved values before the transaction
 * is posted, only when the form held pending organizations. Lets the caller
 * keep the stored ids so a retry does not create them again.
 * @param client - Optional API client to use for the requests.
 * @returns Nothing; rejects when the organization or the transaction request
 * fails.
 */
export async function postStudyTransaction(
  parties: StudyPartiesFormValues,
  buildEntries: (resolved: StudyPartiesFormValues) => BundleEntry[],
  onResolved?: (values: StudyPartiesFormValues) => void,
  client?: ApiClient
): Promise<void> {
  const resolved = await resolvePendingOrganizations(parties, client);
  if ((parties.newOrganizations ?? []).length > 0) {
    onResolved?.(resolved.values);
  }
  const bundle: Bundle = {
    resourceType: 'Bundle',
    type: 'transaction',
    entry: buildEntries(resolved.values)
  };
  await apiRequest('POST', FHIR_BUNDLE_PATH, { body: bundle, client });
}
