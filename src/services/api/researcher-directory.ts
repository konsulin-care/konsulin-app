import type { ApiClient } from '@/services/api';
import { apiRequest } from '@/services/api-request';
import type { AxiosInstance } from 'axios';

/** Outcome of looking up a researcher by email. */
export type ResearcherLookupStatus =
  'researcher' | 'not_researcher' | 'not_found';

/** A researcher's affiliation with an organization. */
export interface ResearcherAffiliation {
  /** PractitionerRole id linking practitioner and organization. */
  practitionerRoleId: string;
  /** Organization id. */
  organizationId: string;
  /** Display name of the organization. */
  organizationName: string;
}

/** Result of a researcher lookup by email. */
export interface ResearcherLookupResult {
  /** Lookup outcome. */
  status: ResearcherLookupStatus;
  /** Practitioner id when one exists. */
  practitionerId?: string;
  /** Practitioner display name when one exists. */
  name?: string;
  /** Known affiliations; empty when none. */
  affiliations: ResearcherAffiliation[];
}

/**
 * Organization to link on invite: an existing organization id, a ROR
 * organization, or a free-form organization name.
 */
export type ResearcherInviteOrganization =
  | { id: string }
  | {
      rorId: string;
      name: string;
      city?: string;
      country?: string;
      website?: string;
    }
  | { name: string; country?: string; website?: string };

/** Body of the researcher invite/register request. */
export interface ResearcherInviteRequest {
  /** Invitee email address. */
  email: string;
  /** Optional display name. */
  name?: string;
  /** Optional organizations; empty means the backend default org. */
  organizations?: ResearcherInviteOrganization[];
}

/** Result of registering or inviting a researcher. */
export interface ResearcherInviteResult {
  /** Practitioner id of the researcher. */
  practitionerId: string;
  /** Practitioner display name. */
  name: string;
  /** Whether a new practitioner was created. */
  created: boolean;
  /** Whether an invitation was sent. */
  invited: boolean;
  /** Affiliations after registration. */
  affiliations: ResearcherAffiliation[];
}

/** Wire shape of a lookup response; affiliations may be absent. */
interface ResearcherLookupResponse {
  status: ResearcherLookupStatus;
  practitionerId?: string;
  name?: string;
  affiliations?: ResearcherAffiliation[];
}

/** Endpoint for researcher lookup and registration. */
const RESEARCHERS_PATH = '/api/v1/research/researchers';

/**
 * Loose plausibility check for an email address: local part, `@`, and a
 * domain containing a dot. Avoids a backtracking-prone regular expression.
 *
 * @param email - Normalized email.
 * @returns True when the email looks like `local@domain.tld`.
 */
function isPlausibleEmail(email: string): boolean {
  const at = email.indexOf('@');
  if (at <= 0 || at !== email.lastIndexOf('@')) {
    return false;
  }
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  const dot = domain.indexOf('.');
  return (
    local.length > 0 &&
    dot > 0 &&
    dot < domain.length - 1 &&
    !/\s/.test(local) &&
    !/\s/.test(domain)
  );
}

/**
 * Trim and lowercase an email address.
 *
 * @param email - Raw email.
 * @returns The normalized email.
 */
function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Look up a researcher by exact email.
 *
 * Returns `not_found` without issuing a request when the email is not a
 * plausible address, and normalizes a missing `affiliations` field to `[]`.
 *
 * @param email - Email to look up.
 * @param client - Optional API client instance.
 * @returns The lookup result.
 */
export async function lookupResearcherByEmail(
  email: string,
  client?: ApiClient
): Promise<ResearcherLookupResult> {
  const normalized = normalizeEmail(email);
  if (!isPlausibleEmail(normalized)) {
    return { status: 'not_found', affiliations: [] };
  }

  const data = await apiRequest<ResearcherLookupResponse>(
    'GET',
    `${RESEARCHERS_PATH}?email=${encodeURIComponent(normalized)}`,
    { client }
  );
  return { ...data, affiliations: data.affiliations ?? [] };
}

/**
 * Register or invite a researcher by email.
 *
 * Sends the trimmed lowercase email; a blank `name` is omitted from the body.
 *
 * @param API - Axios instance used for the request.
 * @param body - Invite/register payload.
 * @returns The registered researcher with affiliations.
 */
export async function registerResearcher(
  API: AxiosInstance,
  body: ResearcherInviteRequest
): Promise<ResearcherInviteResult> {
  const name = body.name?.trim();
  const payload: ResearcherInviteRequest = {
    email: normalizeEmail(body.email),
    ...(name ? { name } : {}),
    ...(body.organizations ? { organizations: body.organizations } : {})
  };

  const response = await API.post<ResearcherInviteResult>(
    RESEARCHERS_PATH,
    payload
  );
  return response.data;
}
