import { useQuery } from '@tanstack/react-query';
import { type Bundle, type Location } from 'fhir/r4';
import type { ApiClient } from './api';
import { apiRequest } from './api-request';

// ---------------------------------------------------------------------------
// Work hours helper
// ---------------------------------------------------------------------------

/**
 * Determine today's operating hours from Location.hoursOfOperation.
 *
 * @param location - FHIR Location resource with optional hoursOfOperation
 * @returns "Open until {HH:mm}" if currently open, "Opens at {HH:mm}" if not yet open, or "Closed today"
 */
export function getTodayHours(location: Location): string {
  const hours = location.hoursOfOperation;
  if (!hours?.length) return 'Closed today';

  const todayNames = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
  const todayName = todayNames[new Date().getDay()];
  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const entry = hours.find(h =>
    h.daysOfWeek?.some(d => d.toLowerCase() === todayName)
  );

  if (!entry?.openingTime || !entry?.closingTime) return 'Closed today';

  /** Parse HH:MM(:ss) to total minutes since midnight. */
  const parseTime = (t: string) => {
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
  };

  const open = parseTime(entry.openingTime);
  const close = parseTime(entry.closingTime);
  const closingDisplay = entry.closingTime.split(':').slice(0, 2).join(':');
  const openingDisplay = entry.openingTime.split(':').slice(0, 2).join(':');

  if (currentMinutes >= open && currentMinutes < close) {
    return `Open until ${closingDisplay}`;
  }
  if (currentMinutes < open) {
    return `Opens at ${openingDisplay}`;
  }
  return 'Closed today';
}

// ---------------------------------------------------------------------------
// Role constants
// ---------------------------------------------------------------------------

const ROLE_PATIENT = 'Patient';
const ROLE_GUEST = 'Guest';
const ROLE_ADMIN = 'Clinic Admin';
const ROLE_PRACTITIONER = 'Practitioner';

// ---------------------------------------------------------------------------
// Services
// ---------------------------------------------------------------------------

/**
 * Fetch active organizations that have at least one active Location.
 * Returns data shaped as { code, name }[] for LocationCombobox compatibility.
 */
export async function fetchActiveOrganizations(client?: ApiClient) {
  const url =
    '/fhir/Organization?active=true&_has:Location:organization:status=active&_elements=id,name';
  const data = await apiRequest<Bundle>('GET', url, { client });
  return (data.entry ?? []).map(e => ({
    code: (e.resource as { id: string }).id,
    name: (e.resource as { name?: string }).name ?? ''
  }));
}

export type UseClinicLocationsParams = {
  role: string;
  fhirId?: string;
  orgId?: string;
  city?: string;
  organization?: string;
  province?: string;
};

/** Build the FHIR Location query path for the given role and filters. */
function clinicLocationsPath({
  role,
  fhirId,
  orgId,
  city,
  organization,
  province
}: UseClinicLocationsParams): string {
  let base: string;

  if (role === ROLE_ADMIN && orgId) {
    base = `/fhir/Location?organization=${orgId}`;
  } else if (role === ROLE_PRACTITIONER && fhirId) {
    return `/fhir/PractitionerRole?practitioner=${fhirId}&_include=PractitionerRole:location`;
  } else {
    base = '/fhir/Location';
  }

  let sep = base.includes('?') ? '&' : '?';

  if (organization) {
    base += `${sep}organization=${encodeURIComponent(organization)}`;
    sep = '&';
  }

  if (province) {
    base += `${sep}address-state=${encodeURIComponent(province)}`;
    sep = '&';
  }

  if (city) {
    base += `${sep}address-city=${encodeURIComponent(city)}`;
  }

  return base;
}

/** Fetch Location resources scoped to the user's role. */
export async function fetchClinicLocations(
  params: UseClinicLocationsParams,
  client?: ApiClient
): Promise<Location[]> {
  const response = await apiRequest<Bundle>(
    'GET',
    clinicLocationsPath(params),
    { client }
  );
  const entries = response.entry ?? [];

  return entries
    .filter(e => e.resource?.resourceType === 'Location')
    .map(e => e.resource as Location);
}

/** Create a new FHIR Location resource. */
export async function createLocation(
  payload: Location,
  client?: ApiClient
): Promise<Location> {
  return apiRequest<Location>('POST', '/fhir/Location', {
    body: payload,
    client
  });
}

/** Fetch a full FHIR Location resource by id. */
export async function fetchLocation(
  locationId: string,
  client?: ApiClient
): Promise<Location> {
  return apiRequest<Location>(
    'GET',
    `/fhir/Location/${encodeURIComponent(locationId)}`,
    { client }
  );
}

/** Update an existing FHIR Location resource. */
export async function updateLocation(
  locationId: string,
  payload: Location,
  client?: ApiClient
): Promise<Location> {
  return apiRequest<Location>(
    'PUT',
    `/fhir/Location/${encodeURIComponent(locationId)}`,
    { body: payload, client }
  );
}

/** Fetch bundle entries for a Location with a PractitionerRole fallback. */
export async function fetchClinicLocationPractitioners(
  locationId: string,
  client?: ApiClient
) {
  const primaryPath =
    `/fhir/PractitionerRole?location=${encodeURIComponent(locationId)}&status=active` +
    '&_include=PractitionerRole:practitioner' +
    '&_include=PractitionerRole:service' +
    '&_include=PractitionerRole:organization' +
    '&_include=PractitionerRole:location';
  const primary = await apiRequest<Bundle>('GET', primaryPath, { client });
  const primaryEntries = primary.entry ?? [];
  if (primaryEntries.length > 0) {
    return primaryEntries;
  }

  const fallback = await apiRequest<Bundle>(
    'GET',
    `/fhir/Location?_id=${encodeURIComponent(locationId)}&_include=Location:organization`,
    { client }
  );
  return fallback.entry ?? [];
}

// ---------------------------------------------------------------------------
// Hooks
// ---------------------------------------------------------------------------

/**
 * Fetch active organizations that have at least one active Location.
 */
export function useListActiveOrganizations(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['active-organizations'],
    queryFn: () => fetchActiveOrganizations(),
    enabled: options?.enabled ?? true,
    staleTime: 5 * 60 * 1000
  });
}

/**
 * Fetch Location resources scoped to the user's role.
 *
 * Patient/Guest:  GET /fhir/Location
 * Clinic Admin:   GET /fhir/Location?organization=<orgId>
 * Practitioner:   GET /fhir/PractitionerRole?practitioner=<id>&_include=PractitionerRole:location
 */
export function useClinicLocations(params: UseClinicLocationsParams) {
  const { role, fhirId, orgId, city, organization, province } = params;
  const enabled =
    role === ROLE_PATIENT ||
    role === ROLE_GUEST ||
    (role === ROLE_ADMIN && Boolean(orgId)) ||
    (role === ROLE_PRACTITIONER && Boolean(fhirId));

  return useQuery({
    queryKey: [
      'clinic-locations',
      role,
      fhirId,
      orgId,
      city,
      organization,
      province
    ],
    queryFn: () => fetchClinicLocations(params),
    enabled
  });
}

/**
 * Fetch bundle entries for a given Location — two-step query.
 */
export function useClinicLocationPractitioners(locationId: string) {
  return useQuery({
    queryKey: ['clinic-location-practitioners', locationId],
    queryFn: () => fetchClinicLocationPractitioners(locationId),
    enabled: Boolean(locationId)
  });
}
