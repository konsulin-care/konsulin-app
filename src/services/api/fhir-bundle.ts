import type { ApiClient } from '@/services/api';
import { apiRequest } from '@/services/api-request';
import { useMutation } from '@tanstack/react-query';
import type { Bundle } from 'fhir/r4';

/**
 * Submit a FHIR transaction bundle to the proxy endpoint.
 *
 * Accepts a complete FHIR Bundle (transaction type) containing entries
 * with resources and request instructions (POST/PUT), POSTs it to
 * `/fhir` (via the `/proxy` baseURL), and returns the response Bundle.
 *
 * @param bundle - The FHIR transaction bundle to submit
 * @param client - Optional API client override
 * @returns The response Bundle from the FHIR server
 */
export async function submitFhirBundle(
  bundle: Bundle,
  client?: ApiClient
): Promise<Bundle> {
  return apiRequest<Bundle>('POST', '/fhir', { body: bundle, client });
}

/**
 * React Query mutation hook for submitting FHIR transaction bundles.
 *
 * Wraps submitFhirBundle for use in components. On success the response
 * bundle is returned from mutateAsync.
 */
export function useFhirBundleSubmit() {
  return useMutation({
    mutationKey: ['fhir-bundle-submit'],
    mutationFn: (bundle: Bundle) => submitFhirBundle(bundle)
  });
}
