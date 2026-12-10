/** Minimal shape of a ROR v2 organization name entry. */
interface RorName {
  /** The name text. */
  value?: string;
  /** Name kinds, e.g. `ror_display`, `label`, `alias`, `acronym`. */
  types?: string[];
  /** ISO language code, or null. */
  lang?: string | null;
}

/** Minimal shape of a ROR v2 geonames detail block. */
interface RorGeonamesDetails {
  /** City name. */
  name?: string;
  /** Country name. */
  country_name?: string;
  /** ISO country code. */
  country_code?: string;
}

/** Minimal shape of a ROR v2 location entry. */
interface RorLocation {
  /** Nested geonames details. */
  geonames_details?: RorGeonamesDetails;
}

/** Minimal shape of a ROR v2 link entry. */
interface RorLink {
  /** Link kind, e.g. `website`. */
  type?: string;
  /** The URL. */
  value?: string;
}

/** A ROR v2 organization as returned by the public search API. */
interface RorOrganizationsItem {
  /** Canonical ROR URL, e.g. `https://ror.org/05abcde12`. */
  id?: string;
  /** Lifecycle status such as `active`. */
  status?: string;
  /** Organization types, e.g. `education`. */
  types?: string[];
  /** All recorded names. */
  names?: RorName[];
  /** Physical locations. */
  locations?: RorLocation[];
  /** External links. */
  links?: RorLink[];
}

/** The list envelope returned by the ROR v2 organizations search. */
interface RorOrganizationsResponse {
  /** Total number of matches. */
  number_of_results?: number;
  /** Result page. */
  items?: RorOrganizationsItem[];
}

/** A ROR organization reduced to the fields the researcher form needs. */
export interface RorOrganization {
  /** ROR id suffix, e.g. `05abcde12` (the part after `https://ror.org/`). */
  rorId: string;
  /** Display name, taken from the `ror_display` name entry. */
  name: string;
  /** Label, alias and acronym names other than the display name. */
  aliases: string[];
  /** City of the first location. */
  city?: string;
  /** Country name of the first location. */
  country?: string;
  /** Website link, when present. */
  website?: string;
  /** Organization types. */
  types: string[];
}

/** Base URL of the public ROR v2 organizations API. */
const ROR_API_URL = 'https://api.ror.org/v2/organizations';

/** Minimum trimmed query length before a request is issued. */
const MIN_QUERY_LENGTH = 3;

/** Name types that contribute alias values. */
const ALIAS_NAME_TYPES = new Set(['label', 'alias', 'acronym']);

/** Prefix of a canonical ROR URL. */
const ROR_ID_PREFIX = 'https://ror.org/';

/**
 * Strip the `https://ror.org/` prefix from a ROR URL.
 *
 * @param id - Canonical ROR URL or bare id.
 * @returns The bare ROR id suffix.
 */
function rorIdFromUrl(id: string): string {
  return id.startsWith(ROR_ID_PREFIX) ? id.slice(ROR_ID_PREFIX.length) : id;
}

/**
 * Collect alias values from the name entries.
 *
 * @param names - All name entries of an organization.
 * @param displayName - The display name to exclude from the aliases.
 * @returns Unique alias values in source order.
 */
function collectAliases(names: RorName[], displayName: string): string[] {
  const aliases: string[] = [];
  for (const entry of names) {
    const value = entry.value?.trim();
    if (!value || value === displayName) continue;
    const kinds = entry.types ?? [];
    if (!kinds.some(kind => ALIAS_NAME_TYPES.has(kind))) continue;
    if (!aliases.includes(value)) aliases.push(value);
  }
  return aliases;
}

/**
 * Extract the display name from the name entries.
 *
 * @param names - All name entries of an organization.
 * @returns The `ror_display` value, falling back to the first name.
 */
function displayName(names: RorName[]): string {
  const preferred = names.find(entry =>
    (entry.types ?? []).includes('ror_display')
  );
  return (preferred?.value ?? names[0]?.value ?? '').trim();
}

/**
 * Map a raw ROR v2 item to the form's reduced shape.
 *
 * @param item - One organization entry from the ROR API.
 * @returns The reduced organization.
 */
function toRorOrganization(item: RorOrganizationsItem): RorOrganization {
  const names = item.names ?? [];
  const name = displayName(names);
  const details = item.locations?.[0]?.geonames_details;
  const website = item.links?.find(link => link.type === 'website')?.value;

  return {
    rorId: rorIdFromUrl(item.id ?? ''),
    name,
    aliases: collectAliases(names, name),
    ...(details?.name ? { city: details.name } : {}),
    ...(details?.country_name ? { country: details.country_name } : {}),
    ...(website ? { website } : {}),
    types: item.types ?? []
  };
}

/**
 * Search the public ROR v2 registry for active organizations.
 *
 * Runs in the browser against the public API; no BFF or FHIR client is
 * involved. Returns an empty list without a request when the trimmed query is
 * shorter than three characters, and throws on non-OK responses.
 *
 * @param query - Free text query typed by the researcher.
 * @param signal - Optional abort signal for in-flight cancellation.
 * @returns One reduced organization per ROR item.
 */
export async function searchRor(
  query: string,
  signal?: AbortSignal
): Promise<RorOrganization[]> {
  const trimmed = query.trim();
  if (trimmed.length < MIN_QUERY_LENGTH) return [];

  const url = `${ROR_API_URL}?query=${encodeURIComponent(trimmed)}&filter=status:active`;
  const response = await fetch(url, signal ? { signal } : undefined);
  if (!response.ok) {
    throw new Error(
      `ROR search failed with ${response.status} ${response.statusText}`
    );
  }

  const body = (await response.json()) as RorOrganizationsResponse;
  return (body.items ?? []).map(item => toRorOrganization(item));
}
