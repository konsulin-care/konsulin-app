import type { ApiClient } from '@/services/api';
import { apiRequest } from '@/services/api-request';
import type { Bundle, Practitioner, PractitionerRole, Schedule } from 'fhir/r4';

type PractitionerName = {
  use: string;
  family: string;
  given: string[];
};

/**
 * Parse full name into FHIR HumanName parts.
 * Last space-separated token becomes family name, rest become given names.
 */
export function parseName(fullName: string): PractitionerName {
  const parts = fullName.trim().split(/\s+/);
  const given = parts.slice(0, -1);
  const family = parts.at(-1) ?? '';
  return {
    use: 'official',
    family,
    given: given.length > 0 ? given : [family]
  };
}

/** Extract first entry ID from a FHIR Bundle search response. */
export function extractFirstEntryId(data: Bundle | undefined): string | null {
  const entry = data?.entry?.[0]?.resource;
  return entry?.id ?? null;
}

/** Resolve existing Practitioner by email or create one. */
export async function resolveOrCreatePractitioner(
  email: string,
  name: string,
  client?: ApiClient
): Promise<{ id: string; created: boolean }> {
  const searchData = await apiRequest<Bundle>(
    'GET',
    `/fhir/Practitioner?email=${encodeURIComponent(email)}&_elements=name`,
    { client }
  );

  const existingId = extractFirstEntryId(searchData);
  if (existingId) return { id: existingId, created: false };

  const parsedName = parseName(name);
  const created = await apiRequest<Practitioner>('POST', '/fhir/Practitioner', {
    body: {
      resourceType: 'Practitioner',
      active: true,
      name: [parsedName],
      telecom: [
        {
          system: 'email',
          value: email,
          use: 'work'
        }
      ]
    },
    client
  });

  return { id: created.id ?? '', created: true };
}

/** Resolve existing PractitionerRole or create one. */
export async function resolveOrCreatePractitionerRole(
  practitionerId: string,
  orgId: string,
  locId: string,
  client?: ApiClient
): Promise<string> {
  const params: string[] = [
    `organization=Organization/${orgId}`,
    `practitioner=Practitioner/${practitionerId}`
  ];

  if (locId) {
    params.push(`location=Location/${locId}`);
  }

  const searchData = await apiRequest<Bundle>(
    'GET',
    `/fhir/PractitionerRole?${params.join('&')}`,
    { client }
  );

  const existingId = extractFirstEntryId(searchData);
  if (existingId) return existingId;

  const payload: Record<string, unknown> = {
    resourceType: 'PractitionerRole',
    active: true,
    practitioner: {
      reference: `Practitioner/${practitionerId}`
    },
    organization: {
      reference: `Organization/${orgId}`
    }
  };

  if (locId) {
    payload.location = {
      reference: `Location/${locId}`
    };
  }

  const created = await apiRequest<PractitionerRole>(
    'POST',
    '/fhir/PractitionerRole',
    { body: payload, client }
  );
  return created.id ?? '';
}

/** Resolve existing Schedule or create one. */
export async function resolveOrCreateSchedule(
  practitionerId: string,
  roleId: string,
  client?: ApiClient
): Promise<string> {
  const searchData = await apiRequest<Bundle>(
    'GET',
    `/fhir/Schedule?actor=PractitionerRole/${roleId}`,
    { client }
  );

  const existingId = extractFirstEntryId(searchData);
  if (existingId) return existingId;

  const created = await apiRequest<Schedule>('POST', '/fhir/Schedule', {
    body: {
      resourceType: 'Schedule',
      actor: [
        { reference: `Practitioner/${practitionerId}` },
        { reference: `PractitionerRole/${roleId}` }
      ]
    },
    client
  });

  return created.id ?? '';
}
