import { resolvePendingOrganizations } from '@/app/research/resolve-pending-organizations';
import type { StudyPartiesFormValues } from '@/app/research/study-parties-schema';
import type { AxiosInstance } from 'axios';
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
 * @param API - The authenticated FHIR client.
 * @param parties - The study party form values.
 * @param buildEntries - Builds the bundle entries from the resolved values.
 * @returns Nothing; rejects when the organization or the transaction request
 * fails.
 */
export async function postStudyTransaction(
  API: AxiosInstance,
  parties: StudyPartiesFormValues,
  buildEntries: (resolved: StudyPartiesFormValues) => BundleEntry[]
): Promise<void> {
  const resolved = await resolvePendingOrganizations(API, parties);
  const bundle: Bundle = {
    resourceType: 'Bundle',
    type: 'transaction',
    entry: buildEntries(resolved.values)
  };
  await API.post(FHIR_BUNDLE_PATH, bundle);
}
