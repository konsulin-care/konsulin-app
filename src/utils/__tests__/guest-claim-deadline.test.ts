import { describe, expect, it } from 'vitest';

import {
  GUEST_CLAIM_WINDOW_MS,
  guestClaimDeadline
} from '../guest-claim-deadline';

describe('guestClaimDeadline', () => {
  it('returns the session expiry when it is a finite number', () => {
    const expiresAt = Date.parse('2026-05-01T00:00:00.000Z');

    expect(
      guestClaimDeadline({
        expiresAt,
        authored: ['2026-04-01T00:00:00.000Z']
      })
    ).toBe(expiresAt);
  });

  it('falls back to the earliest valid authored timestamp plus 24 hours', () => {
    const earliest = Date.parse('2026-04-01T08:00:00.000Z');

    expect(
      guestClaimDeadline({
        expiresAt: Number.NaN,
        authored: [
          undefined,
          '2026-04-03T08:00:00.000Z',
          '2026-04-01T08:00:00.000Z',
          'not-a-date'
        ]
      })
    ).toBe(earliest + GUEST_CLAIM_WINDOW_MS);
  });

  it('returns null without an expiry or valid authored timestamp', () => {
    expect(
      guestClaimDeadline({ expiresAt: null, authored: [undefined, 'nope'] })
    ).toBeNull();
  });
});
