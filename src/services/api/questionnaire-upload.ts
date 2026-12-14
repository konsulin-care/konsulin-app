import type { Questionnaire } from 'fhir/r4';
import type { ApiClient } from '../api';
import { apiRequest } from '../api-request';

/**
 * Uploads a prepared Questionnaire payload to the FHIR API.
 *
 * @param payload - Questionnaire resource to persist.
 * @param client - Optional API client instance.
 * @returns The saved Questionnaire with the server-assigned id.
 */
export async function uploadQuestionnaire(
  payload: Questionnaire,
  client?: ApiClient
): Promise<Questionnaire> {
  const response = await apiRequest<{ id: string }>(
    'POST',
    '/fhir/Questionnaire',
    { body: payload, client }
  );
  return { ...payload, id: response.id };
}
