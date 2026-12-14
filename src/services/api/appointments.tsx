import { getUtcDayRange } from '@/utils/helper';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { Bundle, Slot } from 'fhir/r4';
import { getAPI, type ApiClient } from '../api';
import { apiRequest } from '../api-request';

/** Payload for the relay booking endpoint. */
export type RelayBookingPayload = {
  readonly patientId: string;
  readonly practitionerRoleId: string;
  readonly practitionerId: string;
  readonly healthcareServiceId: string;
  readonly scheduleId: string;
  readonly organizationId: string;
  readonly date: string;
  readonly startTime: string;
  readonly endTime: string;
  readonly timezone: string;
  readonly condition: string;
};

/** Response from the relay booking endpoint. */
export type RelayBookingResponse = {
  readonly slotId: string;
  readonly invoiceId: string;
  readonly appointmentId: string;
  readonly fee: { value: number; currency: string };
  readonly healthcareServiceName: string;
};

/** Payload for paying an appointment via online payment. */
export type PayAppointmentPayload = {
  patientId: string;
  invoiceId: string;
  appointmentId: string;
  practitionerRoleId: string;
  slotId: string;
  condition: string;
  healthcareServiceId: string;
};

/** Fetch upcoming appointments for a patient relative to a date. */
export async function fetchUpcomingAppointments(
  patientId: string,
  dateReference: string,
  client?: ApiClient
): Promise<Bundle | null> {
  const { utcStart } = getUtcDayRange(new Date(dateReference));
  const data = await apiRequest<Bundle>(
    'GET',
    `/fhir/Appointment?actor=Patient/${patientId}&slot.start=ge${utcStart}&_include=Appointment:actor:PractitionerRole&_include:iterate=PractitionerRole:practitioner&_include=Appointment:slot`,
    { client }
  );
  return data || null;
}

/** Fetch all appointments for a patient. */
export async function fetchAllAppointments(
  patientId: string,
  client?: ApiClient
): Promise<Bundle | null> {
  const data = await apiRequest<Bundle>(
    'GET',
    `/fhir/Appointment?actor=Patient/${patientId}&_include=Appointment:actor:PractitionerRole&_include:iterate=PractitionerRole:practitioner&_include=Appointment:slot`,
    { client }
  );
  return data || null;
}

/** Fetch upcoming sessions for a practitioner from a given date. */
export async function fetchUpcomingSessions(
  practitionerId: string,
  dateReference: string,
  client?: ApiClient
): Promise<Bundle | null> {
  const { utcStart } = getUtcDayRange(new Date(dateReference));
  const data = await apiRequest<Bundle>(
    'GET',
    `/fhir/Appointment?actor=Practitioner/${practitionerId}&slot.start=ge${utcStart}&_include=Appointment:actor:Patient&_include=Appointment:slot`,
    { client }
  );
  return data || null;
}

/** Fetch all sessions for a practitioner. */
export async function fetchAllSessions(
  practitionerId: string,
  client?: ApiClient
): Promise<Bundle | null> {
  const data = await apiRequest<Bundle>(
    'GET',
    `/fhir/Appointment?actor=Practitioner/${practitionerId}&_include=Appointment:actor:Patient&_include=Appointment:slot`,
    { client }
  );
  return data || null;
}

/** Fetch today's sessions for a practitioner. */
export async function fetchTodaySessions(
  practitionerId: string,
  dateReference: string,
  client?: ApiClient
): Promise<Bundle | null> {
  const { utcStart, utcEnd } = getUtcDayRange(new Date(dateReference));
  const data = await apiRequest<Bundle>(
    'GET',
    `/fhir/Appointment?_elements=appointmentType,participant,slot&practitioner=${practitionerId}&slot.start=ge${utcStart}&slot.start=le${utcEnd}&_include=Appointment:patient`,
    { client }
  );
  return data || null;
}

/** Create a new appointment via a FHIR bundle. */
export async function createAppointment(
  payload: Bundle,
  client?: ApiClient
): Promise<Bundle['entry']> {
  try {
    const data = await apiRequest<Bundle>('POST', '/fhir', {
      body: payload,
      client
    });
    return data.entry ?? [];
  } catch (error) {
    console.error('Error when booking an appointment:', error);
    throw error;
  }
}

/** Relay a booking request to the BFF, creating Slot and Invoice server-side. */
export async function relayBooking(
  payload: RelayBookingPayload,
  client?: ApiClient
): Promise<RelayBookingResponse> {
  const directClient = client ?? (await getAPI({ proxy: false }));
  return apiRequest<RelayBookingResponse>('POST', '/api/v1/relay/booking', {
    body: payload,
    client: directClient
  });
}

/** Pay for an appointment via online payment. */
export async function payAppointment(
  payload: PayAppointmentPayload,
  client?: ApiClient
): Promise<unknown> {
  try {
    return await apiRequest<unknown>('POST', '/api/v1/pay/appointment', {
      body: payload,
      client
    });
  } catch (error) {
    console.error('Error when paying/booking an appointment:', error);
    throw error;
  }
}

/** Fetch available slots for a practitioner on a given date. */
export async function fetchPractitionerSlots(
  practitionerId: string,
  dateReference: string,
  client?: ApiClient
): Promise<Bundle<Slot> | null> {
  const { utcStart } = getUtcDayRange(new Date(dateReference));
  const data = await apiRequest<Bundle<Slot>>(
    'GET',
    `/fhir/Slot?_has:Appointment:slot:practitioner=${practitionerId}&start=ge${utcStart}`,
    { client }
  );
  return data || null;
}

/** Fetch upcoming appointments for a patient relative to a date. */
export const useGetUpcomingAppointments = ({
  patientId,
  dateReference
}: {
  patientId: string;
  dateReference: string;
}) =>
  useQuery({
    queryKey: ['appointments', patientId, dateReference],
    queryFn: () => fetchUpcomingAppointments(patientId, dateReference),
    staleTime: 60 * 1000,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    enabled: Boolean(patientId) && Boolean(dateReference)
  });

/** Fetch all appointments for a patient. */
export const useGetAllAppointments = ({ patientId }: { patientId: string }) =>
  useQuery({
    queryKey: ['all-appointments', patientId],
    queryFn: () => fetchAllAppointments(patientId),
    enabled: Boolean(patientId)
  });

/** Fetch upcoming sessions for a practitioner from a given date. */
export const useGetUpcomingSessions = ({
  practitionerId,
  dateReference
}: {
  practitionerId: string;
  dateReference: string;
}) =>
  useQuery({
    queryKey: ['sessions', practitionerId, dateReference],
    queryFn: () => fetchUpcomingSessions(practitionerId, dateReference),
    staleTime: 60 * 1000,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    enabled: Boolean(practitionerId) && Boolean(dateReference)
  });

/** Fetch all sessions for a practitioner. */
export const useGetAllSessions = ({
  practitionerId
}: {
  practitionerId: string;
}) =>
  useQuery({
    queryKey: ['all-sessions', practitionerId],
    queryFn: () => fetchAllSessions(practitionerId),
    enabled: Boolean(practitionerId)
  });

/** Fetch today's sessions for a practitioner. */
export const useGetTodaySessions = ({
  practitionerId,
  dateReference,
  enabled = true
}: {
  practitionerId: string;
  dateReference: string;
  enabled?: boolean;
}) =>
  useQuery({
    queryKey: ['today-sessions', practitionerId, dateReference],
    queryFn: () => fetchTodaySessions(practitionerId, dateReference),
    enabled: Boolean(dateReference) && Boolean(practitionerId) && enabled
  });

/** Create a new appointment via FHIR bundle. */
export const useCreateAppointment = () =>
  useMutation({
    mutationKey: ['create-appointments'],
    mutationFn: async (payload: Bundle) => {
      const entries = await createAppointment(payload);
      return entries ?? [];
    }
  });

/** Relay a booking request to the BFF. */
export const useRelayBooking = () =>
  useMutation({
    mutationKey: ['relay-booking'],
    mutationFn: async (payload: RelayBookingPayload) => relayBooking(payload)
  });

/** Pay for an appointment via online payment. */
export const usePayAppointment = () =>
  useMutation({
    mutationKey: ['pay-appointment'],
    mutationFn: async (payload: PayAppointmentPayload) =>
      payAppointment(payload)
  });

/** Fetch available slots for a practitioner on a given date. */
export const useGetPractitionerSlots = ({
  practitionerId,
  dateReference
}: {
  practitionerId: string;
  dateReference: string;
}) =>
  useQuery({
    queryKey: ['slots', practitionerId, dateReference],
    queryFn: () => fetchPractitionerSlots(practitionerId, dateReference),
    enabled: Boolean(practitionerId) && Boolean(dateReference)
  });
