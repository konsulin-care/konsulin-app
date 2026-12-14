import type {
  RecommendationsResponse,
  SpecialtiesResponse
} from '@/types/recommendation';
import { useQuery } from '@tanstack/react-query';
import { getAPI, type ApiClient } from './api';
import { apiRequest } from './api-request';

export interface RecommendationsParams {
  /** Legacy BFF specialty code — drives `/api/recommendations?specialty=` today. */
  specialty: string;
  /** Forward-contract HealthcareService code for the new BFF endpoint. */
  serviceTypeCode?: string;
  /** Forward-contract ICF domain code for the new BFF endpoint. */
  icfDomain?: string;
  lat?: number;
  lon?: number;
}

/**
 * Fetch recommendation cards from the BFF endpoint.
 *
 * Uses the non-proxied instance — `/api/recommendations` is a Go BFF route,
 * not a FHIR proxy path.
 *
 * @param params - Intent params for the recommendation query
 * @param client - optional API client override
 * @returns the recommendations response
 */
export async function fetchRecommendations(
  params: RecommendationsParams,
  client?: ApiClient
): Promise<RecommendationsResponse> {
  const api = client ?? (await getAPI({ proxy: false }));
  const query: Record<string, unknown> = { specialty: params.specialty };
  if (params.serviceTypeCode !== undefined) {
    query.serviceTypeCode = params.serviceTypeCode;
  }
  if (params.icfDomain !== undefined) query.icfDomain = params.icfDomain;
  if (params.lat !== undefined) query.lat = params.lat;
  if (params.lon !== undefined) query.lon = params.lon;
  return apiRequest<RecommendationsResponse>('GET', '/api/recommendations', {
    params: query,
    client: api
  });
}

/**
 * Fetch the BFF-derived distinct specialty list.
 *
 * @param client - optional API client override
 * @returns the specialty list
 */
export async function fetchSpecialties(client?: ApiClient): Promise<string[]> {
  const api = client ?? (await getAPI({ proxy: false }));
  const response = await apiRequest<SpecialtiesResponse>(
    'GET',
    '/api/recommendations/specialties',
    { client: api }
  );
  return response.specialties;
}

/**
 * Fetch recommendation cards from the BFF endpoint.
 *
 * @param params - Intent params; null disables the query (picker shown first)
 */
export const useRecommendations = (params: RecommendationsParams | null) => {
  return useQuery({
    queryKey: ['recommendations', params?.specialty, params?.lat, params?.lon],
    queryFn: async () => {
      if (!params) throw new Error('Recommendations require params');
      return fetchRecommendations(params);
    },
    enabled: Boolean(params?.specialty),
    staleTime: 5 * 60 * 1000
  });
};

/**
 * Fetch the BFF-derived distinct specialty list for the picker/filter.
 */
export const useSpecialties = () => {
  return useQuery({
    queryKey: ['recommendation-specialties'],
    queryFn: () => fetchSpecialties(),
    staleTime: 60 * 1000
  });
};
