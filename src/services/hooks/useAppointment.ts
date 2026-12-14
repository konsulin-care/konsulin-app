import type { ApiClient } from '@/services/api';
import { apiRequest } from '@/services/api-request';
import type { MergedAppointment } from '@/types/appointment';
import { parseMergedAppointments } from '@/utils/helper';
import { useQuery } from '@tanstack/react-query';
import type { Bundle } from 'fhir/r4';

/**
 * Fetch a single appointment bundle by ID with related resources included.
 *
 * @param appointmentId - FHIR Appointment ID
 * @param client - Optional API client override
 * @returns Appointment bundle for the given ID
 */
export async function fetchAppointment(
  appointmentId: string,
  client?: ApiClient
): Promise<Bundle> {
  const params = [
    `_id=${appointmentId}`,
    '_include=Appointment:slot',
    '_include=Appointment:actor:PractitionerRole',
    '_include:iterate=PractitionerRole:practitioner'
  ];
  const url = `/fhir/Appointment?${params.join('&')}`;
  return apiRequest<Bundle>('GET', url, { client });
}

/**
 * Fetch a single appointment by ID with included practitioner/role/slot data.
 *
 * @param appointmentId - FHIR Appointment ID
 * @returns Query result with parsed MergedAppointment or null
 */
export function useAppointment(appointmentId: string) {
  return useQuery<Bundle, Error, MergedAppointment | null>({
    queryKey: ['appointment', appointmentId],
    queryFn: () => fetchAppointment(appointmentId),
    select: data => {
      const parsed = parseMergedAppointments(data);
      return parsed.length > 0 ? parsed[0] : null;
    },
    enabled: Boolean(appointmentId)
  });
}
