import type { RequestPriority } from '@/lib/request-limiter';
import type { ApiClient } from '@/services/api';
import { apiRequest } from '@/services/api-request';

/** Options accepted by {@link fetchFhirResource}. */
export interface FetchFhirResourceOptions {
  params?: Record<string, unknown>;
  signal?: AbortSignal;
  priority?: RequestPriority;
  client?: ApiClient;
}

/**
 * Reads an arbitrary FHIR resource with a single GET request.
 *
 * @param path - FHIR request path.
 * @param options - Query params, abort signal, priority, and optional client.
 * @returns A promise resolving to the response data.
 */
export async function fetchFhirResource<T>(
  path: string,
  options?: FetchFhirResourceOptions
): Promise<T> {
  return apiRequest<T>('GET', path, options);
}
