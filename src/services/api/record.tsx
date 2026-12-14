/* eslint-disable max-lines */
import { IBundleResponse, IJournal } from '@/types/record';
import { toCanonicalQuestionnaireUrl } from '@/utils/fhir/questionnaire-url';
import { getUtcDayRange } from '@/utils/helper';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  Bundle,
  Condition,
  Observation,
  QuestionnaireResponse
} from 'fhir/r4';
import type { ApiClient } from '../api';
import { apiRequest } from '../api-request';

type IFilterRecord = {
  patientId: string;
  startDate: string;
  endDate: string;
};

type RecordResourceType = 'Observation' | 'QuestionnaireResponse' | 'Condition';

type RecordResourceMap = {
  Observation: Observation;
  QuestionnaireResponse: QuestionnaireResponse;
  Condition: Condition;
};

type JournalPayload = Omit<IJournal, 'subject' | 'performer'> & {
  subject?: { reference?: string };
  performer?: { reference?: string }[];
};

/** Build a FHIR batch bundle for fetching patient records. */
function buildRecordBatchPayload(patientId: string) {
  return {
    type: 'batch',
    resourceType: 'Bundle',
    id: 'search-record-for-patient',
    entry: [
      {
        request: {
          method: 'GET',
          url: `/QuestionnaireResponse?patient=${patientId}&author=Patient/${patientId}&_sorted=-_lastUpdated`
        }
      },
      {
        request: {
          method: 'GET',
          url: `/Observation?patient=${patientId}&code=http://loinc.org|51855-5&_sorted=-_lastUpdated`
        }
      },
      {
        request: {
          method: 'GET',
          url: `/Observation?patient=${patientId}&code=http://loinc.org|67855-7&_sorted=-_lastUpdated`
        }
      }
    ]
  };
}

/** Build a FHIR batch bundle for fetching filtered patient records. */
function buildFilteredRecordPayload({
  patientId,
  startDate,
  endDate
}: IFilterRecord) {
  const { utcStart, utcEnd } = getUtcDayRange(
    new Date(startDate),
    new Date(endDate)
  );
  return {
    type: 'batch',
    resourceType: 'Bundle',
    id: 'filter-record-for-patient',
    entry: [
      {
        request: {
          method: 'GET',
          url: `/QuestionnaireResponse?patient=${patientId}&author=Patient/${patientId}&authored=le${utcEnd}&authored=ge${utcStart}&_sorted=-_lastUpdated`
        }
      },
      {
        request: {
          method: 'GET',
          url: `/Observation?patient=${patientId}&code=http://loinc.org|51855-5&date=le${utcEnd}&date=ge${utcStart}&_sorted=-_lastUpdated`
        }
      },
      {
        request: {
          method: 'GET',
          url: `/Observation?patient=${patientId}&code=http://loinc.org|67855-7&date=le${utcEnd}&date=ge${utcStart}&_sorted=-_lastUpdated`
        }
      }
    ]
  };
}

/** Build a FHIR batch bundle for fetching practitioner-view records. */
function buildPractitionerPayload(patientId: string) {
  return {
    type: 'batch',
    resourceType: 'Bundle',
    id: 'search-record-for-practitioner',
    entry: [
      {
        request: {
          method: 'GET',
          url: `/QuestionnaireResponse?patient=${patientId}&_sorted=-_lastUpdated`
        }
      },
      {
        request: {
          method: 'GET',
          url: `/Observation?patient=${patientId}&code=http://loinc.org|51855-5&_sorted=-_lastUpdated`
        }
      },
      {
        request: {
          method: 'GET',
          url: `/QuestionnaireResponse?patient=${patientId}&questionnaire=${toCanonicalQuestionnaireUrl('soap')}&_sorted=-_lastUpdated`
        }
      }
    ]
  };
}

/** Build a FHIR batch bundle for filtered practitioner-view records. */
function buildFilteredPractitionerPayload({
  patientId,
  startDate,
  endDate
}: IFilterRecord) {
  const { utcStart, utcEnd } = getUtcDayRange(
    new Date(startDate),
    new Date(endDate)
  );
  return {
    type: 'batch',
    resourceType: 'Bundle',
    id: 'filter-record-for-practitioner',
    entry: [
      {
        request: {
          method: 'GET',
          url: `/QuestionnaireResponse?patient=${patientId}&authored=le${utcEnd}&authored=ge${utcStart}&_sorted=-_lastUpdated`
        }
      },
      {
        request: {
          method: 'GET',
          url: `/Observation?patient=${patientId}&code=http://loinc.org|51855-5&date=le${utcEnd}&date=ge${utcStart}&_sorted=-_lastUpdated`
        }
      },
      {
        request: {
          method: 'GET',
          url: `/QuestionnaireResponse?patient=${patientId}&questionnaire=${toCanonicalQuestionnaireUrl('soap')}&authored=le${utcEnd}&date=ge${utcStart}&_sorted=-_lastUpdated`
        }
      }
    ]
  };
}

/** Fetch record summaries for a patient. */
export async function fetchRecordSummary(
  patientId: string,
  client?: ApiClient
): Promise<IBundleResponse[]> {
  const data = await apiRequest<Bundle>('POST', '/fhir', {
    body: buildRecordBatchPayload(patientId),
    client
  });
  return (data.entry ?? []) as unknown as IBundleResponse[];
}

/** Fetch filtered record summaries for a patient. */
export async function fetchFilteredRecordSummary(
  args: IFilterRecord,
  client?: ApiClient
): Promise<IBundleResponse[]> {
  const data = await apiRequest<Bundle>('POST', '/fhir', {
    body: buildFilteredRecordPayload(args),
    client
  });
  return (data.entry ?? []) as unknown as IBundleResponse[];
}

/** Fetch patient records from a practitioner perspective. */
export async function fetchPractitionerRecordSummary(
  patientId: string,
  client?: ApiClient
): Promise<Bundle> {
  return apiRequest<Bundle>('POST', '/fhir', {
    body: buildPractitionerPayload(patientId),
    client
  });
}

/** Fetch filtered practitioner-view records. */
export async function fetchFilteredPractitionerRecordSummary(
  args: IFilterRecord,
  client?: ApiClient
): Promise<Bundle> {
  return apiRequest<Bundle>('POST', '/fhir', {
    body: buildFilteredPractitionerPayload(args),
    client
  });
}

/** Fetch a single record by ID and resource type. */
export async function fetchSingleRecord<T extends RecordResourceType>(
  id: string,
  resourceType: T,
  client?: ApiClient
): Promise<RecordResourceMap[T] | null> {
  const data = await apiRequest<RecordResourceMap[T]>(
    'GET',
    `/fhir/${resourceType}/${id}`,
    { client }
  );
  return data ?? null;
}

/** Submit a new journal entry (Observation). */
export async function submitJournal(
  journalData: JournalPayload,
  client?: ApiClient
): Promise<Observation> {
  return apiRequest<Observation>('POST', '/fhir/Observation', {
    body: { ...journalData },
    client
  });
}

/** Update an existing journal entry (Observation). */
export async function updateJournal(
  journalData: JournalPayload,
  client?: ApiClient
): Promise<Observation> {
  return apiRequest<Observation>('PUT', `/fhir/Observation/${journalData.id}`, {
    body: journalData,
    client
  });
}

/** Delete a journal entry (Observation). */
export async function deleteJournal(
  id: string,
  client?: ApiClient
): Promise<void> {
  await apiRequest<unknown>('DELETE', `/fhir/Observation/${id}`, { client });
}

/** Fetch record summaries for a patient within a date range. */
export const useRecordSummary = () => {
  return useMutation<IBundleResponse[], Error, { patientId: string }>({
    mutationKey: ['record-summary-patient'],
    mutationFn: async ({ patientId }) => {
      try {
        return await fetchRecordSummary(patientId);
      } catch (error) {
        console.error('Error fetching record summary:', error);
        throw error;
      }
    }
  });
};

/** Query patient record summary (QuestionnaireResponse + Observations). */
export const useRecordSummaryQuery = (patientId: string) => {
  return useQuery({
    queryKey: ['patient-records', patientId],
    queryFn: () => fetchRecordSummary(patientId),
    enabled: Boolean(patientId),
    staleTime: 60 * 1000
  });
};

/** Filter patient records by date range. */
export const useFilterRecordByDate = () => {
  return useMutation<IBundleResponse[], Error, IFilterRecord>({
    mutationKey: ['filtered-record-summary-patient'],
    mutationFn: async args => {
      try {
        return await fetchFilteredRecordSummary(args);
      } catch (error) {
        console.error('Error fetching record summary:', error);
        throw error;
      }
    }
  });
};

/** Fetch patient records from a practitioner perspective. */
export const useRecordSummaryPractitioner = () => {
  return useMutation<Bundle, Error, { patientId: string }>({
    mutationKey: ['record-summary-practitioner'],
    mutationFn: async ({ patientId }) => {
      try {
        return await fetchPractitionerRecordSummary(patientId);
      } catch (error) {
        console.error('Error fetching record summary:', error);
        throw error;
      }
    }
  });
};

/** Filter practitioner-view records by date range. */
export const useFilterRecordPractitionerByDate = () => {
  return useMutation<Bundle, Error, IFilterRecord>({
    mutationKey: ['filtered-record-summary-practitioner'],
    mutationFn: async args => {
      try {
        return await fetchFilteredPractitionerRecordSummary(args);
      } catch (error) {
        console.error('Error fetching record summary:', error);
        throw error;
      }
    }
  });
};

/** Fetch a single record by ID and resource type. */
export const useGetSingleRecord = <T extends RecordResourceType>({
  id,
  resourceType
}: {
  id: string;
  resourceType: T;
}) => {
  return useQuery({
    queryKey: ['single-record', id],
    queryFn: () => fetchSingleRecord(id, resourceType),
    select: response => response ?? null,
    enabled: Boolean(id) && Boolean(resourceType)
  });
};

/** Submit a new journal entry (Observation). */
export const useSubmitJournal = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: ['journal'],
    mutationFn: async (journalData: JournalPayload) => {
      try {
        return await submitJournal(journalData);
      } catch (error) {
        console.error('Error fetching record summary:', error);
        throw error;
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['journals'] });
    }
  });
};

/** Update an existing journal entry (Observation). */
export const useUpdateJournal = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: ['journal-update'],
    mutationFn: async (journalData: JournalPayload) => {
      try {
        return await updateJournal(journalData);
      } catch (error) {
        console.error('Error fetching record summary:', error);
        throw error;
      }
    },
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({ queryKey: ['journals'] });
      if (variables.id) {
        await queryClient.invalidateQueries({
          queryKey: ['single-record', variables.id]
        });
      }
    }
  });
};

/** Delete a journal entry (Observation). */
export const useDeleteJournal = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: ['journal-delete'],
    mutationFn: async (id: string) => {
      try {
        await deleteJournal(id);
      } catch (error) {
        console.error('Error deleting journal:', error);
        throw error;
      }
    },
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({ queryKey: ['journals'] });
      await queryClient.invalidateQueries({
        queryKey: ['single-record', variables]
      });
    }
  });
};
