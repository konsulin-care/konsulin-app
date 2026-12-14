import { useQuery } from '@tanstack/react-query';
import { getAPI, type ApiClient } from '../api';
import { apiRequest } from '../api-request';

/** Raw wilayah entry returned by the Go BFF. */
interface WilayahEntry {
  id: string;
  name: string;
}

/** Resolve the direct (proxy: false) client unless one is provided. */
async function directClient(client?: ApiClient): Promise<ApiClient> {
  return client ?? (await getAPI({ proxy: false }));
}

/**
 * Fetch all provinces from the Go BFF wilayah endpoint.
 *
 * @param client - Optional API client to use instead of the direct one.
 * @returns The province entries, or null when unavailable.
 */
export async function fetchProvinces(
  client?: ApiClient
): Promise<WilayahEntry[] | null> {
  const api = await directClient(client);
  return apiRequest<WilayahEntry[] | null>('GET', '/api/provinces', {
    client: api
  });
}

/**
 * Fetch cities for a province code from the Go BFF wilayah endpoint.
 *
 * @param provinceCode - Province code to look up.
 * @param client - Optional API client to use instead of the direct one.
 * @returns The city entries, or null when unavailable.
 */
export async function fetchCities(
  provinceCode: number,
  client?: ApiClient
): Promise<WilayahEntry[] | null> {
  const api = await directClient(client);
  const data = await apiRequest<WilayahEntry[] | null>(
    'GET',
    `/api/regencies/${provinceCode}`,
    { client: api }
  );
  return Array.isArray(data) ? data : [];
}

/**
 * Fetch districts for a city code from the Go BFF wilayah endpoint.
 *
 * @param cityCode - City code to look up.
 * @param client - Optional API client to use instead of the direct one.
 * @returns The district entries, or null when unavailable.
 */
export async function fetchDistricts(
  cityCode: number,
  client?: ApiClient
): Promise<WilayahEntry[] | null> {
  const api = await directClient(client);
  const data = await apiRequest<WilayahEntry[] | null>(
    'GET',
    `/api/districts/${cityCode}`,
    { client: api }
  );
  return Array.isArray(data) ? data : [];
}

/** Map wilayah entries to the { code, name } shape used by forms. */
function toOptions(response: WilayahEntry[] | null | undefined) {
  return (response || []).map(entry => ({
    code: entry.id,
    name: entry.name
  }));
}

/** Fetch all provinces from Go BFF wilayah endpoint. */
export const useGetProvinces = () => {
  return useQuery({
    queryKey: ['provinces'],
    queryFn: () => fetchProvinces(),
    select: toOptions
  });
};

/** Fetch cities for a given province code from Go BFF wilayah endpoint. */
export const useGetCities = (provinceCode: number) => {
  return useQuery({
    queryKey: ['cities', provinceCode],
    queryFn: async () => {
      if (provinceCode === 0) return null;
      return fetchCities(provinceCode);
    },
    enabled: provinceCode !== undefined && provinceCode !== null,
    select: toOptions
  });
};

/** Fetch districts for a given city code from Go BFF wilayah endpoint. */
export const useGetDistricts = (cityCode: number) => {
  return useQuery({
    queryKey: ['districts', cityCode],
    queryFn: async () => {
      if (cityCode === 0) return null;
      return fetchDistricts(cityCode);
    },
    enabled: cityCode !== undefined && cityCode !== null,
    select: toOptions
  });
};
