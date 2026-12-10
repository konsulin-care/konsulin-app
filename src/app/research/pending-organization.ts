import { z } from 'zod';

/** Key prefix for a pending organization derived from a ROR id. */
const ROR_KEY_PREFIX = 'ror:';

/** Key prefix for a pending organization created from free text. */
const NEW_KEY_PREFIX = 'new:';

/**
 * Validation shape for an organization that is not (yet) stored in FHIR.
 *
 * The `key` is what the form stores in sponsorOrganizationId and
 * collaboratorOrganizationIds until submit turns it into a real reference.
 */
export const pendingOrganizationShape = z.object({
  key: z.string().min(1),
  name: z.string().min(1),
  rorId: z.string().optional(),
  city: z.string().optional(),
  country: z.string().optional(),
  website: z.string().optional(),
  aliases: z.array(z.string()).optional()
});

/** An organization created or picked in the form but not yet stored in FHIR. */
export type PendingOrganization = z.infer<typeof pendingOrganizationShape>;

/**
 * Build the form key for an organization known only by its ROR id.
 *
 * @param rorId - The bare ROR id suffix.
 * @returns The key `ror:<rorId>`.
 */
export function rorPendingKey(rorId: string): string {
  return `${ROR_KEY_PREFIX}${rorId}`;
}

/**
 * Build a fresh form key for an organization typed in by the user.
 *
 * @returns The key `new:<uuid>`.
 */
export function newPendingKey(): string {
  return `${NEW_KEY_PREFIX}${crypto.randomUUID()}`;
}

/**
 * Tell whether a form id refers to a pending (not yet stored) organization.
 *
 * @param id - The form id to inspect.
 * @returns True for `ror:` and `new:` keys, false for stored ids.
 */
export function isPendingOrganizationId(id: string): boolean {
  return id.startsWith(ROR_KEY_PREFIX) || id.startsWith(NEW_KEY_PREFIX);
}
