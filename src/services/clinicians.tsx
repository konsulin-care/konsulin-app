import { getUtcDayRange } from '@/utils/helper';
import { useMutation, useQuery } from '@tanstack/react-query';

import {
  Bundle,
  BundleEntry,
  HealthcareService,
  Location,
  PractitionerRole
} from 'fhir/r4';
import type { ApiClient } from './api';
import { apiRequest } from './api-request';

/**
 * Fetch practitioner availability for a practitioner role within a date range.
 *
 * @param params - Practitioner role id and encoded start boundary window.
 * @param client - Optional API client instance.
 * @returns The Slot searchset bundle including the schedule.
 */
export async function fetchPractitionerAvailability(
  {
    practitionerRoleId,
    ge,
    le
  }: { practitionerRoleId: string; ge: string; le: string },
  client?: ApiClient
): Promise<Bundle> {
  // Encode datetimes so '+' in timezone is not interpreted as space
  const geParam = encodeURIComponent(ge);
  const leParam = encodeURIComponent(le);
  return apiRequest<Bundle>(
    'GET',
    `/fhir/Slot?schedule.actor=PractitionerRole/${practitionerRoleId}&start=ge${geParam}&start=le${leParam}&_include=Slot:schedule`,
    { client }
  );
}

/**
 * Update a practitioner role resource via PUT.
 *
 * @param payload - The PractitionerRole resource to persist.
 * @param client - Optional API client instance.
 * @returns The updated resource response body.
 */
export async function updatePractitionerRole(
  payload: PractitionerRole,
  client?: ApiClient
): Promise<PractitionerRole> {
  return apiRequest<PractitionerRole>(
    'PUT',
    `/fhir/PractitionerRole/${payload.id}`,
    { body: payload, client }
  );
}

/** Fetch practitioner availability for a given date range. */
export const useFindAvailability = ({
  practitionerRoleId,
  dateReference,
  startFrom,
  startTo,
  dayKey
}: {
  practitionerRoleId: string;
  dateReference?: string | Date | null;
  startFrom?: string; // ISO string boundary with offset, e.g., 2025-10-13T00:00:00+07:00
  startTo?: string; // ISO string boundary with offset, e.g., 2025-10-13T23:59:59+07:00
  dayKey?: string; // cache scoping key for day-level caching (e.g., YYYY-MM-DD+offset)
}) => {
  const computed = dateReference
    ? getUtcDayRange(new Date(dateReference))
    : null;
  const utcStart = computed?.utcStart;
  const utcEnd = computed?.utcEnd;

  const ge = startFrom || utcStart;
  const le = startTo || utcEnd;

  return useQuery({
    queryKey: [
      'find-availability',
      practitionerRoleId,
      dayKey || dateReference || ge
    ],
    queryFn: () =>
      fetchPractitionerAvailability({
        practitionerRoleId,
        ge: ge ?? '',
        le: le ?? ''
      }),
    select: response => response.entry ?? null,
    enabled: Boolean(practitionerRoleId) && Boolean(ge) && Boolean(le),
    staleTime: 5 * 60 * 1000 // 5 minutes
  });
};

/** Mutation hook to update practitioner role info via PATCH. */
export const useUpdatePractitionerInfo = () => {
  return useMutation({
    mutationKey: ['update-practitioner-role'],
    mutationFn: async (payload: PractitionerRole) => {
      try {
        return await updatePractitionerRole(payload);
      } catch (error) {
        console.error('Error when updating practitioner information :', error);
        throw error;
      }
    }
  });
};

/**
 * Return type for useGetPractitionerRoleWorkingLocations.
 */
export type PractitionerWorkingLocationData = {
  practitionerRole: PractitionerRole;
  location?: Location;
  healthcareServices: HealthcareService[];
};

/**
 * Fetch a practitioner's roles with Location and HealthcareService includes.
 *
 * @param practitionerId - FHIR Practitioner ID.
 * @param client - Optional API client instance.
 * @returns The PractitionerRole searchset bundle with includes.
 */
export async function fetchPractitionerRoleWorkingLocations(
  practitionerId: string,
  client?: ApiClient
): Promise<Bundle> {
  return apiRequest<Bundle>(
    'GET',
    `/fhir/PractitionerRole?practitioner=${practitionerId}&_include=PractitionerRole:location&_include=PractitionerRole:service`,
    { client }
  );
}

/**
 * Fetch practitioner's own roles with Location and HealthcareService includes.
 *
 * Used by the practitioner listing page to display working location cards
 * with proper location names and healthcare service descriptions.
 *
 * Query:
 *   /fhir/PractitionerRole?practitioner={id}
 *   &_include=PractitionerRole:location
 *   &_include=PractitionerRole:service
 *
 * @param practitionerId - FHIR Practitioner ID
 * @returns Query result with PractitionerWorkingLocationData[]
 */
export function useGetPractitionerRoleWorkingLocations(practitionerId: string) {
  return useQuery({
    queryKey: ['practitioner-working-locations', practitionerId],
    queryFn: () => fetchPractitionerRoleWorkingLocations(practitionerId),
    select: response => {
      const entries = response.entry ?? [];

      const practitionerRoles = entries.filter(
        (e: BundleEntry) => e.resource?.resourceType === 'PractitionerRole'
      ) as BundleEntry<PractitionerRole>[];

      const locations = entries.filter(
        (e: BundleEntry) => e.resource?.resourceType === 'Location'
      ) as BundleEntry<Location>[];

      const healthcareServices = entries.filter(
        (e: BundleEntry) => e.resource?.resourceType === 'HealthcareService'
      ) as BundleEntry<HealthcareService>[];

      return practitionerRoles.map((role): PractitionerWorkingLocationData => {
        const locationRef =
          role.resource.location?.[0]?.reference?.split('/')[1];
        const location = locations.find(
          l => l.resource.id === locationRef
        )?.resource;

        const hsRefs =
          role.resource.healthcareService?.map(
            h => h.reference?.split('/')[1]
          ) ?? [];
        const services = healthcareServices
          .filter(hs => hs.resource.id && hsRefs.includes(hs.resource.id))
          .map(hs => hs.resource);

        return {
          practitionerRole: role.resource,
          location,
          healthcareServices: services
        };
      });
    },
    enabled: Boolean(practitionerId)
  });
}

export {
  computeFreeSlots,
  useBusySlotsByPractitioner,
  usePractitionerSlots
} from './slots';
