import { useMutation } from '@tanstack/react-query';
import type { PractitionerRole } from 'fhir/r4';
import type { ApiClient } from '../api';
import { apiRequest } from '../api-request';

interface AvailableTime {
  daysOfWeek?: ('mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun')[];
  allDay?: boolean;
  availableStartTime?: string;
  availableEndTime?: string;
}

/**
 * Compute an ISO 8601 datetime string with the browser's local timezone offset.
 * e.g. "2026-07-03T17:30:00+07:00"
 */
function getLocalTimezoneISO(): string {
  const now = new Date();
  const offset = -now.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  /** Pad a number with leading zero to 2 digits. */
  const pad = (n: number) => String(Math.floor(Math.abs(n))).padStart(2, '0');
  const tzHours = pad(offset / 60);
  const tzMinutes = pad(offset % 60);
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}${sign}${tzHours}:${tzMinutes}`;
}

/**
 * Update practitioner role availability
 *
 * @param practitionerRoleId - PractitionerRole resource id.
 * @param availableTime - New availability entries.
 * @param client - Optional API client instance.
 * @returns The updated PractitionerRole resource.
 */
export async function updatePractitionerRoleAvailability(
  practitionerRoleId: string,
  availableTime: AvailableTime[],
  client?: ApiClient
): Promise<PractitionerRole> {
  // First, fetch the current PractitionerRole
  const currentRole = await apiRequest<PractitionerRole>(
    'GET',
    `/fhir/PractitionerRole/${practitionerRoleId}`,
    { client }
  );

  // Update the availableTime and include period.start with browser timezone
  const updatedRole: PractitionerRole = {
    ...currentRole,
    period: { ...currentRole.period, start: getLocalTimezoneISO() },
    availableTime
  };

  return apiRequest<PractitionerRole>(
    'PUT',
    `/fhir/PractitionerRole/${practitionerRoleId}`,
    { body: updatedRole, client }
  );
}

/**
 * Hook for updating practitioner role availability
 */
export function useUpdateAvailability() {
  return useMutation({
    mutationKey: ['update-availability'],
    mutationFn: ({
      practitionerRoleId,
      availableTime
    }: {
      practitionerRoleId: string;
      availableTime: AvailableTime[];
    }) => {
      return updatePractitionerRoleAvailability(
        practitionerRoleId,
        availableTime
      );
    }
  });
}
