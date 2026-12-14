import type { ApiClient } from '@/services/api';
import { apiRequest } from '@/services/api-request';
import { useMutation } from '@tanstack/react-query';
import type { Appointment } from 'fhir/r4';

interface UpdateStatusParams {
  id: string;
  status: Appointment['status'];
}

/**
 * Update an appointment status using fetch-merge-PUT for FHIR full-replacement
 * semantics, preserving all other fields on the resource.
 *
 * @param id - FHIR Appointment ID
 * @param status - New FHIR appointment status
 * @param client - Optional API client override
 * @returns The updated appointment resource
 */
export async function updateAppointmentStatus(
  id: string,
  status: Appointment['status'],
  client?: ApiClient
): Promise<Appointment> {
  const current = await apiRequest<Appointment>(
    'GET',
    `/fhir/Appointment/${id}`,
    { client }
  );
  const updated: Appointment = { ...current, status };
  return apiRequest<Appointment>('PUT', `/fhir/Appointment/${id}`, {
    body: updated,
    client
  });
}

/**
 * Update the status of an appointment.
 *
 * Uses fetch-merge-PUT to comply with FHIR full-replacement semantics:
 * 1. GET the current Appointment resource
 * 2. Set the new status
 * 3. PUT the full resource back
 *
 * Supports all FHIR appointment statuses:
 * proposed | pending | booked | arrived | fulfilled | cancelled | noshow |
 * entered-in-error | checked-in | waitlist
 *
 * @returns Mutation result for updating appointment status
 */
export function useUpdateAppointmentStatus() {
  return useMutation({
    mutationKey: ['update-appointment-status'],
    mutationFn: ({ id, status }: UpdateStatusParams) =>
      updateAppointmentStatus(id, status)
  });
}
