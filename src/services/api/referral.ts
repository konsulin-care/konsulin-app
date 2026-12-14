import {
  buildReferralCommunication,
  buildReferralId,
  type ReferralIdParts
} from '@/utils/referral-communication';
import type { ApiClient } from '../api';
import { apiRequest } from '../api-request';

/**
 * Writes a referral Communication via PUT with If-None-Match so a duplicate
 * (same recipient|sender|batch) is rejected by the server with 409.
 *
 * @param parts - Recipient, sender, and batch identifiers.
 * @param client - Optional API client instance.
 * @returns True when created, false when it already exists.
 */
export async function writeReferralCommunication(
  parts: ReferralIdParts,
  client?: ApiClient
): Promise<boolean> {
  const id = await buildReferralId(parts);
  const communication = buildReferralCommunication({ id, ...parts });
  try {
    await apiRequest('PUT', `/fhir/Communication/${id}`, {
      body: communication,
      headers: { 'If-None-Match': '*' },
      client
    });
    return true;
  } catch (error) {
    if (isConflictError(error)) return false;
    throw error;
  }
}

/**
 * True when an error is an HTTP 409 conflict (resource already exists).
 *
 * @param error - Caught error, possibly an axios error with a response.
 * @returns Whether the error carries a 409 status.
 */
function isConflictError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const response = (error as { response?: { status?: number } }).response;
  return response?.status === 409;
}
