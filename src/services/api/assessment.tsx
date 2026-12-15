/* eslint-disable max-lines */
import { dbDelete, STORES } from '@/lib/indexeddb';
import { enqueueSubmission } from '@/lib/submission-queue';
import {
  isNetworkError,
  QUESTIONNAIRE_RESPONSE_KIND,
  SOAP_BUNDLE_KIND
} from '@/lib/submission-replay';
import { IQuestionnaireResponse } from '@/types/assessment';
import { toCanonicalQuestionnaireUrl } from '@/utils/fhir/questionnaire-url';
import { markGuestSubmission } from '@/utils/redirect-intent';
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient
} from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  Bundle,
  BundleEntry,
  PlanDefinition,
  Questionnaire,
  QuestionnaireResponse,
  Reference,
  ResearchStudy
} from 'fhir/r4';
import {
  buildAnonymousIdentifier,
  ensureAnonymousSession
} from '../anonymous-session';
import type { ApiClient } from '../api';
import { apiRequest } from '../api-request';

/** Parse a canonical URL or reference to extract the resource ID. */
function parseCanonicalOrReference(
  value?: string,
  expectedType?: string
): string | null {
  if (!value) return null;

  const withoutVersion = value.split('|')[0];
  try {
    const url = new URL(withoutVersion);
    if (expectedType === 'Questionnaire') {
      const segments = url.pathname.split('/').filter(Boolean);
      if (segments.length > 0) {
        return segments.at(-1);
      }
    }
  } catch {
    // Not a full URL; continue with reference parsing.
  }

  const parts = withoutVersion.split('/');

  if (!expectedType) {
    return parts.length > 1 ? parts.at(-1) || null : withoutVersion;
  }

  const typeIndex = parts.indexOf(expectedType);
  if (typeIndex !== -1 && parts[typeIndex + 1]) {
    return parts[typeIndex + 1];
  }

  if (parts.length === 2 && parts[0] === expectedType) {
    return parts[1];
  }

  if (parts.length === 1) {
    return parts[0];
  }

  return null;
}

export const RESULT_BRIEF_PLACEHOLDER =
  'The data is still being processed, kindly visit this page later.';

/**
 * Returned by submission mutations when the response was queued for
 * offline replay instead of being sent. Kept opaque so callers can
 * detect the queued state without changing the mutation's public type.
 */
export const OFFLINE_QUEUED = { queued: true } as const;

/**
 * Fetch active research studies for a given date.
 *
 * @param today - Reference date formatted as yyyy-MM-dd.
 * @param client - Optional API client instance.
 * @returns Bundle of ResearchStudy and PlanDefinition resources.
 */
export async function fetchOngoingResearch(
  today: string,
  client?: ApiClient
): Promise<Bundle> {
  return apiRequest<Bundle>(
    'GET',
    `/fhir/ResearchStudy?date=ge${today}&status=active&_include=ResearchStudy:protocol`,
    { client }
  );
}

/** Fetch a single questionnaire Bundle by id. */
export async function fetchQuestionnaire(
  questionnaireId: number | string,
  client?: ApiClient
): Promise<Bundle<Questionnaire>> {
  return apiRequest<Bundle<Questionnaire>>(
    'GET',
    `/fhir/Questionnaire?_id=${questionnaireId}`,
    { client }
  );
}

/** Fetch the SOAP questionnaire resource. */
export async function fetchSoapQuestionnaire(
  client?: ApiClient
): Promise<Questionnaire> {
  return apiRequest<Questionnaire>('GET', '/fhir/Questionnaire/soap', {
    client
  });
}

/** Submit a SOAP questionnaire response bundle. */
export async function submitSoapBundle(
  bundle: Bundle,
  client?: ApiClient
): Promise<Bundle> {
  return apiRequest<Bundle>('POST', '/fhir', { body: bundle, client });
}

/** Create a completed questionnaire response. */
export async function createQuestionnaireResponse(
  payload: QuestionnaireResponse,
  client?: ApiClient
): Promise<QuestionnaireResponse> {
  return apiRequest<QuestionnaireResponse>(
    'POST',
    '/fhir/QuestionnaireResponse',
    { body: payload, client }
  );
}

/** Update an existing questionnaire response by id. */
export async function updateQuestionnaireResponse(
  id: string | undefined,
  payload: QuestionnaireResponse,
  client?: ApiClient
): Promise<QuestionnaireResponse> {
  return apiRequest<QuestionnaireResponse>(
    'PUT',
    `/fhir/QuestionnaireResponse/${id}`,
    { body: payload, client }
  );
}

/** Fetch a questionnaire response or search for a patient's responses. */
export async function fetchQuestionnaireResponse(
  {
    questionnaireId,
    patientId
  }: Pick<IQuestionnaireResponse, 'questionnaireId' | 'patientId'>,
  client?: ApiClient
): Promise<Bundle> {
  const baseUrl = '/fhir/QuestionnaireResponse';
  let url: string;
  if (!patientId && questionnaireId) {
    url = `${baseUrl}/${questionnaireId}`;
  } else {
    const canonical = questionnaireId
      ? toCanonicalQuestionnaireUrl(questionnaireId)
      : '';
    const questionnaireParam = canonical ? `&questionnaire=${canonical}` : '';
    url = `${baseUrl}?patient=${patientId}${questionnaireParam}&_elements=item&_sort=-_lastUpdated`;
  }
  return apiRequest<Bundle>('GET', url, { client });
}

/** Fetch questionnaires matching a search query and optional context. */
export async function fetchQuestionnaireSearch(
  query: string,
  context?: string,
  client?: ApiClient
): Promise<Bundle<Questionnaire>> {
  let url =
    '/fhir/Questionnaire?_elements=title,description&subject-type=Person,Patient';
  if (query) {
    url += `&_text=${encodeURIComponent(query)}`;
  }
  if (context) {
    url += `&context=${context}`;
  }
  return apiRequest<Bundle<Questionnaire>>('GET', url, { client });
}

/** Fetch curated regular questionnaires with display fields. */
export async function fetchCuratedAssessments(
  client?: ApiClient
): Promise<Bundle<Questionnaire>> {
  return apiRequest<Bundle<Questionnaire>>(
    'GET',
    '/fhir/Questionnaire?context=regular&status=active&_elements=id,title,description,extension,useContext,code',
    { client }
  );
}

/** Fetch featured popular questionnaires with display fields. */
export async function fetchFeaturedAssessments(
  client?: ApiClient
): Promise<Bundle<Questionnaire>> {
  return apiRequest<Bundle<Questionnaire>>(
    'GET',
    '/fhir/Questionnaire?context=popular&_elements=id,title,description,extension,useContext,code',
    { client }
  );
}

/** Fetch legacy popular questionnaires as BundleEntries. */
export async function fetchPopularAssessments(
  client?: ApiClient
): Promise<Bundle<Questionnaire>> {
  return apiRequest<Bundle<Questionnaire>>(
    'GET',
    '/fhir/Questionnaire?_elements=title,description&subject-type=Person,Patient&context=popular',
    { client }
  );
}

/** Fetch ongoing active research studies with linked questionnaires. */
export const useOngoingResearch = () => {
  return useQuery({
    queryKey: ['research'],
    queryFn: async () => {
      const today = format(new Date(), 'yyyy-MM-dd');
      return fetchOngoingResearch(today);
    },
    select: data => {
      let entries: unknown[];
      if (Array.isArray(data?.entry)) {
        entries = data.entry;
      } else if (Array.isArray(data)) {
        entries = data;
      } else {
        entries = [];
      }

      const resources = (entries as BundleEntry[]).map(e => e.resource);

      const researchStudies = resources.filter(
        (resource): resource is ResearchStudy =>
          resource?.resourceType === 'ResearchStudy'
      );

      const planDefinitions = resources.filter(
        (resource): resource is PlanDefinition =>
          resource?.resourceType === 'PlanDefinition'
      );

      if (researchStudies.length === 0) return [];

      const planToQuestionnaires: Record<string, string[]> = {};

      planDefinitions.forEach((plan: PlanDefinition) => {
        if (!plan?.id) return;

        const questionnaireIds: string[] =
          plan.action?.flatMap(action => {
            const canId = parseCanonicalOrReference(
              action.definitionCanonical,
              'Questionnaire'
            );

            return canId ? [canId] : [];
          }) || [];

        const planId: string = plan.id;

        planToQuestionnaires[planId] = [...new Set(questionnaireIds)];
      });

      return researchStudies.map((study: ResearchStudy) => {
        const protocolRefs: Reference[] = study.protocol ?? [];

        const planIds = protocolRefs
          .map((protocol: Reference) =>
            parseCanonicalOrReference(protocol.reference, 'PlanDefinition')
          )
          .filter((x): x is string => x !== null);

        const questionnaireIds = planIds.flatMap(
          planId => planToQuestionnaires[planId] || []
        );

        return {
          resource: study,
          questionnaireIds
        };
      });
    }
  });
};

/**
 * Shared query options for fetching a single questionnaire by ID.
 *
 * @param questionnaireId - Questionnaire id to fetch.
 * @returns TanStack Query options keyed by ['assessments', questionnaireId].
 */
export const questionnaireQueryOptions = (questionnaireId: number | string) =>
  queryOptions({
    queryKey: ['assessments', questionnaireId],
    queryFn: async () => fetchQuestionnaire(questionnaireId),
    staleTime: 30_000,
    retry: 1
  });

/** Fetch a single questionnaire by ID. */
export const useQuestionnaire = (questionnaireId: number | string) => {
  return useQuery({
    ...questionnaireQueryOptions(questionnaireId),
    select: response => {
      return response.entry ?? null;
    }
  });
};

/** Fetch the SOAP questionnaire. */
export const useQuestionnaireSoap = () => {
  return useQuery({
    queryKey: ['SOAP'],
    queryFn: async () => fetchSoapQuestionnaire(),
    select: response => {
      return response || null;
    }
  });
};

/** Submit a SOAP questionnaire response bundle. */
export const useSubmitSoapBundle = () => {
  return useMutation({
    mutationKey: ['soap-response'],
    mutationFn: async (bundle: Bundle) => {
      try {
        return await submitSoapBundle(bundle);
      } catch (error) {
        if (isNetworkError(error)) {
          await enqueueSubmission(SOAP_BUNDLE_KIND, bundle, {
            label: 'Session note'
          });
          return OFFLINE_QUEUED as unknown as Bundle;
        }
        throw error;
      }
    }
  });
};

/** Submit a completed questionnaire response.
 *
 * @param questionnaireId - Questionnaire id the response answers.
 * @param isAuthenticated - Whether the submitter is signed in.
 * @param label - Optional queue label for offline replays.
 * @param draftOwnerId - IndexedDB draft owner whose copy is removed after a
 *   successful authenticated submit. Defaults to the empty (guest) owner.
 */
export const useSubmitQuestionnaire = (
  questionnaireId: string,
  isAuthenticated: boolean,
  label?: string,
  draftOwnerId?: string
) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: ['assessment-responses', questionnaireId],
    mutationFn: async (questionnaireResponse: QuestionnaireResponse) => {
      const { author, item, meta, resourceType, subject } =
        questionnaireResponse;

      const timestamp = new Date().toISOString();

      let identifier = questionnaireResponse.identifier;
      let ownerId = '';
      if (!isAuthenticated) {
        try {
          const guestId = await ensureAnonymousSession(false);
          identifier = buildAnonymousIdentifier(guestId);
          ownerId = guestId;
        } catch (error) {
          // Offline anonymous: keep any existing identifier and let the
          // queue replay the fully-prepared payload once back online.
          if (!isNetworkError(error)) throw error;
        }
      }

      const payload: QuestionnaireResponse = {
        author,
        item,
        identifier,
        resourceType,
        questionnaire: toCanonicalQuestionnaireUrl(questionnaireId),
        status: 'completed',
        authored: timestamp,
        subject,
        // Research codings from withResearchTags must survive the payload.
        ...(meta ? { meta } : {})
      };

      try {
        const response = await createQuestionnaireResponse(payload);

        // Only delete draft after successful server submission.
        if (isAuthenticated) {
          dbDelete(STORES.assessmentDrafts, [
            draftOwnerId ?? '',
            questionnaireId
          ]).catch((err: unknown) => console.warn('[IndexedDB]', err));
        } else {
          markGuestSubmission();
        }

        return response;
      } catch (error) {
        // Network-level failure: queue for replay instead of failing the
        // submission. The marker keeps the mutation's public type stable.
        if (isNetworkError(error)) {
          await enqueueSubmission(QUESTIONNAIRE_RESPONSE_KIND, payload, {
            ownerId,
            label
          });
          return OFFLINE_QUEUED as unknown as QuestionnaireResponse;
        }
        throw error;
      }
    },
    onSuccess: () => {
      // Reflect the new contribution in research progress widgets.
      // skipcq: JS-0098 - fire-and-forget query invalidation
      void queryClient.invalidateQueries({ queryKey: ['research'] });
      void queryClient.invalidateQueries({ queryKey: ['research-counts'] });
    }
  });
};

/** Update an existing submitted questionnaire response. */
export const useUpdateSubmitQuestionnaire = (
  questionnaireId: string,
  isAuthenticated: boolean
) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: ['assessment-responses', questionnaireId],
    mutationFn: async (questionnaireResponse: QuestionnaireResponse) => {
      const { author, id, item, meta, resourceType, subject } =
        questionnaireResponse;

      const timestamp = new Date().toISOString();

      if (isAuthenticated) {
        localStorage.removeItem(`response_${questionnaireId}`);
      }

      let identifier = questionnaireResponse.identifier;
      if (!isAuthenticated) {
        const guestId = await ensureAnonymousSession(false);
        identifier = buildAnonymousIdentifier(guestId);
      }

      const payload: QuestionnaireResponse = {
        id,
        author,
        item,
        identifier,
        resourceType,
        questionnaire: toCanonicalQuestionnaireUrl(questionnaireId),
        status: 'completed',
        authored: timestamp,
        subject,
        // Research codings from withResearchTags must survive the payload.
        ...(meta ? { meta } : {})
      };
      const response = await updateQuestionnaireResponse(id, payload);

      if (!isAuthenticated) markGuestSubmission();

      return response;
    },
    onSuccess: () => {
      // Reflect the updated contribution in research progress widgets.
      // skipcq: JS-0098 - fire-and-forget query invalidation
      void queryClient.invalidateQueries({ queryKey: ['research'] });
      void queryClient.invalidateQueries({ queryKey: ['research-counts'] });
    }
  });
};

/** Fetch questionnaire response for a patient. */
export const useQuestionnaireResponse = ({
  questionnaireId,
  patientId,
  enabled
}: IQuestionnaireResponse) => {
  return useQuery({
    queryKey: ['questionnaire-response', questionnaireId, patientId],
    queryFn: async () =>
      fetchQuestionnaireResponse({ questionnaireId, patientId }),
    select: response => response || null,
    enabled
  });
};

/**
 * Standalone search function for questionnaires that can be used with generic search hooks
 * @param query Search query text
 * @param context Optional context filter (popular/regular/research)
 * @returns Promise that resolves to an array of BundleEntry
 */
export const searchQuestionnaires = async (
  query: string,
  context?: string,
  client?: ApiClient
): Promise<BundleEntry[]> => {
  try {
    let url =
      '/fhir/Questionnaire?_elements=title,description&subject-type=Person,Patient';

    if (context) {
      url += `&context=${context}`;
    }

    if (query) {
      // Try multiple search strategies for better FHIR compatibility
      const searchStrategies = [
        `&_text=${encodeURIComponent(query)}`, // Primary: _text search
        `&title:contains=${encodeURIComponent(query)}`, // Fallback: title contains
        `&description:contains=${encodeURIComponent(query)}` // Fallback: description contains
      ];

      // Try each strategy until one succeeds
      for (const strategy of searchStrategies) {
        try {
          const testUrl = url + strategy;
          const data = await apiRequest<Bundle<Questionnaire>>('GET', testUrl, {
            client
          });

          // If we get results, return them
          // eslint-disable-next-line max-depth
          if (data.entry && data.entry.length > 0) {
            return data.entry ?? [];
          }
        } catch (strategyError) {
          console.warn(
            'Search strategy failed, trying next:',
            strategy,
            (strategyError as Error).message
          );
          // Continue to next strategy
        }
      }

      // If no strategy worked, return empty array
      return [];
    }

    const data = await apiRequest<Bundle<Questionnaire>>('GET', url, {
      client
    });
    return data.entry ?? [];
  } catch (error) {
    console.error('Error searching questionnaires:', error);
    // Return empty array instead of throwing to maintain consistent behavior
    return [];
  }
};

/**
 * Enhanced search hook for questionnaires with context filtering support
 * @param query Search query text
 * @param context Optional context filter (popular/regular/research)
 * @returns useQuery result with questionnaire search results
 */
export const useSearchQuestionnaire = (query: string, context?: string) => {
  return useQuery({
    queryKey: ['search-questionnaire', query, context],
    queryFn: async () => fetchQuestionnaireSearch(query, context),
    select: response => response.entry ?? [],
    enabled: Boolean(query) && query.length >= 3 // Only enable if query is meaningful
  });
};

/**
 * Fetch the curated 100 questionnaires (context=regular) with all needed fields.
 *
 * Returns Questionnaire resources directly (not BundleEntries).
 */
export const useCuratedAssessments = () => {
  return useQuery({
    queryKey: ['curated-assessments'],
    queryFn: async () => fetchCuratedAssessments(),
    select: response =>
      (response.entry ?? [])
        .map(e => e.resource)
        .filter((r): r is Questionnaire => r?.resourceType === 'Questionnaire')
  });
};

/**
 * Fetch featured (popular) questionnaires with all needed fields.
 *
 * Returns Questionnaire resources directly (not BundleEntries).
 */
export const useFeaturedAssessments = () => {
  return useQuery({
    queryKey: ['featured-assessments'],
    queryFn: async () => fetchFeaturedAssessments(),
    select: response =>
      (response.entry ?? [])
        .map(e => e.resource)
        .filter((r): r is Questionnaire => r?.resourceType === 'Questionnaire')
  });
};

/** Fetch popular assessments (legacy — returns BundleEntries). */
export const usePopularAssessments = () => {
  return useQuery({
    queryKey: ['popular-assessments'],
    queryFn: async () => fetchPopularAssessments(),
    select: response => response.entry ?? null
  });
};
