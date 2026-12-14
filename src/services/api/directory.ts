import type { QueryClient } from '@tanstack/react-query';
import type { Bundle, PractitionerRole, Resource } from 'fhir/r4';
import type { ApiClient } from '../api';
import { apiRequest } from '../api-request';

/** Directory cache entries stay fresh for one hour. */
export const DIRECTORY_STALE_TIME = 60 * 60_000;

/** Maximum number of ids per FHIR search request. */
const CHUNK_SIZE = 50;

/** Resource types the directory resolves. */
type DirectoryType = 'PractitionerRole' | 'Practitioner' | 'Organization';

const DIRECTORY_TYPES: ReadonlySet<DirectoryType> = new Set([
  'PractitionerRole',
  'Practitioner',
  'Organization'
]);

/**
 * Cache key of one directory resource.
 *
 * @param type - FHIR resource type.
 * @param id - Bare resource id.
 * @returns The `['directory', type, id]` query key.
 */
export function directoryKey(
  type: string,
  id: string
): readonly ['directory', string, string] {
  return ['directory', type, id] as const;
}

/**
 * Split a list into fixed-size chunks.
 *
 * @param values - Values to split.
 * @param size - Maximum chunk size.
 * @returns The chunks in original order.
 */
function chunk<T>(values: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < values.length; i += size) {
    chunks.push(values.slice(i, i + size));
  }
  return chunks;
}

/**
 * Parse a `Type/id` reference into its parts, ignoring unknown types.
 *
 * @param reference - FHIR reference string.
 * @returns Type and id, or undefined when the reference is not directoryable.
 */
function parseReference(
  reference: string
): { type: DirectoryType; id: string } | undefined {
  const [type, id] = reference.split('/').filter(Boolean);
  if (!type || !id) return undefined;
  return DIRECTORY_TYPES.has(type as DirectoryType)
    ? { type: type as DirectoryType, id }
    : undefined;
}

/**
 * Read a fresh directory entry from the cache.
 *
 * @param queryClient - TanStack query client holding the directory cache.
 * @param type - FHIR resource type.
 * @param id - Bare resource id.
 * @returns The cached resource when present and younger than the stale time.
 */
function readFresh(
  queryClient: QueryClient,
  type: DirectoryType,
  id: string
): Resource | undefined {
  const state = queryClient.getQueryState<Resource>(directoryKey(type, id));
  if (!state?.data) return undefined;
  return Date.now() - state.dataUpdatedAt < DIRECTORY_STALE_TIME
    ? state.data
    : undefined;
}

/**
 * Follow the party references of a cached PractitionerRole.
 *
 * A fresh target joins the directory immediately; a missing one is queued for
 * its own fetch chunk. Roles fetched from the network already carry their
 * includes, so this only covers cache-served roles.
 *
 * @param queryClient - TanStack query client holding the directory cache.
 * @param role - PractitionerRole served from the cache.
 * @param directory - Map collecting the resolved resources.
 * @param missing - Per-type id queues for the fetch chunks.
 */
function followCachedRole(
  queryClient: QueryClient,
  role: PractitionerRole,
  directory: Map<string, Resource>,
  missing: Record<DirectoryType, string[]>
): void {
  const refs = [role.practitioner?.reference, role.organization?.reference];
  for (const reference of refs) {
    if (!reference) continue;
    const parsed = parseReference(reference);
    if (!parsed) continue;
    const key = `${parsed.type}/${parsed.id}`;
    if (directory.has(key)) continue;
    const cached = readFresh(queryClient, parsed.type, parsed.id);
    if (cached) {
      directory.set(key, cached);
      continue;
    }
    if (!missing[parsed.type].includes(parsed.id)) {
      missing[parsed.type].push(parsed.id);
    }
  }
}

/**
 * Seed every resource of a bundle, included ones included, into the cache.
 *
 * @param queryClient - TanStack query client holding the directory cache.
 * @param bundle - Searchset bundle.
 * @param directory - Map collecting the resolved resources.
 */
function seedBundle(
  queryClient: QueryClient,
  bundle: Bundle<Resource>,
  directory: Map<string, Resource>
): void {
  for (const entry of bundle.entry ?? []) {
    const resource = entry.resource;
    if (!resource?.resourceType || !resource.id) continue;
    const key = `${resource.resourceType}/${resource.id}`;
    queryClient.setQueryData(
      directoryKey(resource.resourceType, resource.id),
      resource
    );
    directory.set(key, resource);
  }
}

/**
 * Fetch a batch of resources by id and seed them into the directory cache.
 *
 * @param queryClient - TanStack query client holding the directory cache.
 * @param client - Authenticated FHIR client.
 * @param url - Search URL with an `_id` placeholder replaced per chunk.
 * @param ids - Bare ids to fetch.
 * @param directory - Map collecting the resolved resources.
 */
async function fetchChunks(
  queryClient: QueryClient,
  client: ApiClient | undefined,
  url: (ids: string[]) => string,
  ids: string[],
  directory: Map<string, Resource>
): Promise<void> {
  for (const idsChunk of chunk(ids, CHUNK_SIZE)) {
    const data = await apiRequest<Bundle<Resource>>('GET', url(idsChunk), {
      client
    });
    seedBundle(queryClient, data, directory);
  }
}

/**
 * Resolve study party names into the per-resource directory cache.
 *
 * Cached entries younger than {@link DIRECTORY_STALE_TIME} are reused; the
 * remaining ids are fetched in chunks of 50, PractitionerRoles with their
 * practitioner and organization includes. A failed request rejects.
 *
 * @param queryClient - TanStack query client holding the directory cache.
 * @param references - `Type/id` references to resolve.
 * @param client - Authenticated FHIR client.
 * @returns Every resolved resource keyed by `Type/id`, cached ones included.
 */
export function fetchDirectory(
  queryClient: QueryClient,
  references: string[],
  client?: ApiClient
): Promise<Map<string, Resource>>;
/**
 * @deprecated removed by the directory caller migration
 *
 * @param queryClient - TanStack query client holding the directory cache.
 * @param API - Authenticated FHIR client.
 * @param references - `Type/id` references to resolve.
 * @returns Every resolved resource keyed by `Type/id`, cached ones included.
 */
export function fetchDirectory(
  queryClient: QueryClient,
  API: ApiClient,
  references: string[]
): Promise<Map<string, Resource>>;
/**
 * Resolve study party names into the per-resource directory cache.
 *
 * @param queryClient - TanStack query client holding the directory cache.
 * @param referencesOrClient - References in the standard order, or the legacy client argument.
 * @param clientOrReferences - Client in the standard order, or legacy references.
 * @returns Every resolved resource keyed by `Type/id`, cached ones included.
 */
export async function fetchDirectory(
  queryClient: QueryClient,
  referencesOrClient: string[] | ApiClient,
  clientOrReferences?: ApiClient | string[]
): Promise<Map<string, Resource>> {
  const references = Array.isArray(referencesOrClient)
    ? referencesOrClient
    : (clientOrReferences as string[]);
  const client = Array.isArray(referencesOrClient)
    ? (clientOrReferences as ApiClient | undefined)
    : referencesOrClient;
  const directory = new Map<string, Resource>();
  const missing: Record<DirectoryType, string[]> = {
    PractitionerRole: [],
    Practitioner: [],
    Organization: []
  };

  const cachedRoles: PractitionerRole[] = [];

  for (const reference of new Set(references)) {
    const parsed = parseReference(reference);
    if (!parsed) continue;
    const cached = readFresh(queryClient, parsed.type, parsed.id);
    if (cached) {
      directory.set(`${parsed.type}/${parsed.id}`, cached);
      if (cached.resourceType === 'PractitionerRole') {
        cachedRoles.push(cached as PractitionerRole);
      }
      continue;
    }
    missing[parsed.type].push(parsed.id);
  }

  for (const role of cachedRoles) {
    followCachedRole(queryClient, role, directory, missing);
  }

  await fetchChunks(
    queryClient,
    client,
    ids =>
      `/fhir/PractitionerRole?_id=${ids.join(',')}` +
      '&_include=PractitionerRole:practitioner' +
      '&_include=PractitionerRole:organization&_count=100',
    missing.PractitionerRole,
    directory
  );
  await fetchChunks(
    queryClient,
    client,
    ids => `/fhir/Organization?_id=${ids.join(',')}&_count=100`,
    missing.Organization,
    directory
  );
  await fetchChunks(
    queryClient,
    client,
    ids => `/fhir/Practitioner?_id=${ids.join(',')}&_count=100`,
    missing.Practitioner,
    directory
  );

  return directory;
}
