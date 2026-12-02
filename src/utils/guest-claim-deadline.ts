/**
 * Guest claim window length in milliseconds (24 hours).
 */
export const GUEST_CLAIM_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Input for {@link guestClaimDeadline}.
 */
export interface GuestClaimDeadlineInput {
  /** Anonymous session JWT expiry (epoch ms), or null when unknown. */
  expiresAt: number | null;
  /** Authored timestamps of the guest's responses. */
  authored: readonly (string | undefined)[];
}

/**
 * Resolves the guest claim deadline.
 *
 * Prefers the session token expiry when it is a finite number, otherwise falls
 * back to the earliest valid authored timestamp plus {@link GUEST_CLAIM_WINDOW_MS}.
 *
 * @param input - Session expiry and authored timestamps.
 * @returns Deadline in epoch milliseconds, or null when neither source is valid.
 */
export function guestClaimDeadline(
  input: GuestClaimDeadlineInput
): number | null {
  if (typeof input.expiresAt === 'number' && Number.isFinite(input.expiresAt)) {
    return input.expiresAt;
  }

  let earliest: number | null = null;

  for (const authored of input.authored) {
    if (!authored) {
      continue;
    }

    const timestamp = Date.parse(authored);

    if (!Number.isFinite(timestamp)) {
      continue;
    }

    if (earliest === null || timestamp < earliest) {
      earliest = timestamp;
    }
  }

  if (earliest === null) {
    return null;
  }

  return earliest + GUEST_CLAIM_WINDOW_MS;
}
