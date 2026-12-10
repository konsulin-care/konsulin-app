import {
  rorPendingKey,
  type PendingOrganization
} from '@/app/research/pending-organization';
import type { OrganizationSearchResult } from '@/services/api/party-search';
import type { RorOrganization } from '@/services/api/ror-search';

/** One row of the organization picker. */
export interface OrganizationOption {
  /** Stored Organization id, or a `ror:`/`new:` pending key. */
  id: string;
  /** Display name. */
  name: string;
  /** Secondary line, `City, Country` when known. */
  location?: string;
  /** Present when the organization is not stored yet. */
  pending?: PendingOrganization;
}

/**
 * Join city and country into the secondary line.
 *
 * @param city - City name, when known.
 * @param country - Country name, when known.
 * @returns `City, Country`, the single known part, or undefined.
 */
function formatLocation(
  city: string | undefined,
  country: string | undefined
): string | undefined {
  const parts = [city, country].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : undefined;
}

/**
 * Build the pending organization entry for a ROR-only result.
 *
 * @param result - The ROR organization from the public API.
 * @returns The pending organization carrying the ROR metadata.
 */
function toPending(result: RorOrganization): PendingOrganization {
  return {
    key: rorPendingKey(result.rorId),
    name: result.name,
    rorId: result.rorId,
    ...(result.city ? { city: result.city } : {}),
    ...(result.country ? { country: result.country } : {}),
    ...(result.website ? { website: result.website } : {}),
    ...(result.aliases.length > 0 ? { aliases: result.aliases } : {})
  };
}

/**
 * Merge the FHIR name search, the ROR search and the stored ROR matches into
 * one picker list.
 *
 * Local results keep their order and come first. A ROR result already stored
 * in FHIR becomes an option with the stored Organization id and is skipped
 * when the name search already returned it. ROR results without a stored
 * match become pending options keyed by `ror:<rorId>`.
 *
 * @param local - Results of the FHIR `Organization?name=` search.
 * @param ror - Results of the public ROR search.
 * @param stored - ROR id to stored Organization map from the identifier lookup.
 * @returns The deduplicated picker options.
 */
export function mergeOrganizationOptions(
  local: OrganizationSearchResult[],
  ror: RorOrganization[],
  stored: Map<string, OrganizationSearchResult>
): OrganizationOption[] {
  const options: OrganizationOption[] = [];
  const seen = new Set<string>();

  for (const entry of local) {
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    options.push({ id: entry.id, name: entry.name });
  }

  for (const entry of ror) {
    const match = stored.get(entry.rorId);
    const id = match ? match.id : rorPendingKey(entry.rorId);
    if (seen.has(id)) continue;
    seen.add(id);

    const location = formatLocation(entry.city, entry.country);
    options.push({
      id,
      name: match?.name || entry.name,
      ...(location ? { location } : {}),
      ...(match ? {} : { pending: toPending(entry) })
    });
  }

  return options;
}
