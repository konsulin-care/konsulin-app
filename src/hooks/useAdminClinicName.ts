'use client';

import { STORES, dbGet } from '@/lib/indexeddb';
import { fetchFhirResource } from '@/services/api/fhir-read';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

/** Result of resolving the clinic name for the managing admin. */
export interface AdminClinicNameResult {
  clinicName: string | undefined;
  isLoading: boolean;
}

/**
 * Reads the saved clinic_organization preference from IndexedDB and fetches
 * the matching FHIR Organization name when the user is a clinic admin.
 *
 * @param isAdmin - Whether the current user is a clinic admin.
 * @returns The resolved clinic name and loading state.
 */
export function useAdminClinicName(isAdmin: boolean): AdminClinicNameResult {
  const [selectedClinicId, setSelectedClinicId] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) return;
    dbGet<{ value: string }>(STORES.uiPreferences, ['', 'clinic_organization'])
      .then(saved => {
        if (saved?.value) setSelectedClinicId(saved.value);
        return null;
      })
      .catch(() => {
        /* IndexedDB unavailable */
      });
  }, [isAdmin]);

  const { data: clinicName, isLoading: isClinicNameLoading } = useQuery({
    queryKey: ['clinic-name', selectedClinicId],
    queryFn: async () => {
      const data = await fetchFhirResource<unknown>(
        `/fhir/Organization/${selectedClinicId}?_elements=name`
      );
      const name =
        data && typeof data === 'object' && 'name' in data
          ? (data as Record<string, unknown>).name
          : undefined;
      return typeof name === 'string' && name ? name : '-';
    },
    enabled: isAdmin && selectedClinicId !== null
  });

  return {
    clinicName: isAdmin ? clinicName : undefined,
    isLoading: isAdmin && isClinicNameLoading
  };
}
