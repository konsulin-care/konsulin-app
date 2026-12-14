import type { ApiClient } from '@/services/api';
import { apiRequest } from '@/services/api-request';

/** Endpoint that stores or resolves study-party organizations. */
const ORGANIZATIONS_PATH = '/api/v1/research/organizations';

/** One organization the study form wants stored, keyed by its form key. */
export interface StudyOrganizationRequest {
  /** Opaque form key (`ror:<rorId>` or `new:<uuid>`) echoed back by the API. */
  key: string;
  /** Display name of the organization. */
  name: string;
  /** Bare ROR id suffix, when the organization comes from the registry. */
  rorId?: string;
  /** Alternate names of the organization. */
  aliases?: string[];
  /** City of the organization. */
  city?: string;
  /** Country of the organization. */
  country?: string;
  /** Website URL of the organization. */
  website?: string;
}

/** Raw answer of the endpoint: no success/message/data envelope. */
interface StudyOrganizationsResponse {
  resolved?: Record<string, string>;
}

/**
 * Drop the optional fields that are undefined so the body carries only values.
 *
 * @param organization - The request entry to clean.
 * @returns A copy without undefined fields.
 */
function compact(
  organization: StudyOrganizationRequest
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(organization).filter(([, value]) => value !== undefined)
  );
}

/**
 * Store or resolve study-party organizations through the backend.
 *
 * A ROR entry resolves to the existing or newly stored Organization; an entry
 * without a ROR id is always created. Returns without a request for an empty
 * batch.
 *
 * @param organizations - The keyed organizations to store or resolve.
 * @param client - API client to use; defaults to the shared API client.
 * @returns Requested form key to bare Organization id.
 */
export async function createStudyOrganizations(
  organizations: StudyOrganizationRequest[],
  client?: ApiClient
): Promise<Map<string, string>> {
  const resolved = new Map<string, string>();
  if (organizations.length === 0) return resolved;

  const data = await apiRequest<StudyOrganizationsResponse>(
    'POST',
    ORGANIZATIONS_PATH,
    {
      body: { organizations: organizations.map(entry => compact(entry)) },
      client
    }
  );

  const requested = new Set(organizations.map(entry => entry.key));
  for (const [key, id] of Object.entries(data.resolved ?? {})) {
    if (requested.has(key)) resolved.set(key, id);
  }
  return resolved;
}
