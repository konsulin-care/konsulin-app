import type { HttpMethod } from '@/lib/admin/endpoints';
import { getAPI, type ApiClient } from '@/services/api';
import { apiRequest } from '@/services/api-request';

/** Error shape used to extract a backend message without importing axios. */
interface AdminKeyError {
  response?: { data?: { message?: unknown } };
}

/**
 * Issues a superadmin API request through the BFF proxy.
 *
 * @param method - HTTP method
 * @param path - backend path (e.g. /fhir/Organization) — /proxy prefix implied
 * @param body - optional JSON payload (POST/PUT)
 * @param params - optional query parameters (GET)
 * @param client - optional API client override
 * @returns the response data
 */
export async function adminRequest<T>(
  method: HttpMethod,
  path: string,
  body?: Record<string, unknown>,
  params?: Record<string, unknown>,
  client?: ApiClient
): Promise<T> {
  return apiRequest<T>(method, path, { body, params, client });
}

/**
 * Submits the superadmin API key to the BFF, which stores it in an HttpOnly
 * cookie. The key never reaches client-side storage.
 *
 * @param apiKey - superadmin API key
 * @param client - optional API client override
 */
export async function setAdminKey(
  apiKey: string,
  client?: ApiClient
): Promise<void> {
  const api = client ?? (await getAPI({ proxy: false }));
  await apiRequest('POST', '/api/admin/key', {
    body: { apiKey },
    client: api
  });
}

/**
 * Clears the BFF-held superadmin key cookie (lock button).
 *
 * @param client - optional API client override
 */
export async function clearAdminKey(client?: ApiClient): Promise<void> {
  const api = client ?? (await getAPI({ proxy: false }));
  await apiRequest('DELETE', '/api/admin/key', { client: api });
}

/**
 * Extracts a human-readable message from an admin API error without ever
 * echoing the key value.
 *
 * @param err - thrown error (axios or otherwise)
 * @returns backend message when present, else a generic fallback
 */
export function parseAdminKeyError(err: unknown): string {
  const apiErr = err as AdminKeyError | undefined;
  const message = apiErr?.response?.data?.message;
  if (typeof message === 'string' && message.length > 0) {
    return message;
  }
  return 'An unexpected error occurred';
}
