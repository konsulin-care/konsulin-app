import { describe, expect, it } from 'vitest';

import { formatRelativeTime } from '../format-relative-time';

const NOW = new Date('2026-12-10T12:00:00Z');

/**
 * Builds an ISO timestamp relative to the fixed reference date.
 *
 * @param secondsAgo - Seconds before the reference date.
 * @returns The ISO 8601 timestamp.
 */
function ago(secondsAgo: number): string {
  return new Date(NOW.getTime() - secondsAgo * 1000).toISOString();
}

describe('formatRelativeTime', () => {
  it('returns just now for timestamps under a minute old', () => {
    expect(formatRelativeTime(ago(20), 'en', NOW)).toBe('just now');
    expect(formatRelativeTime(ago(20), 'id', NOW)).toBe('baru saja');
  });

  it('returns compact minute, hour and day labels under seven days', () => {
    expect(formatRelativeTime(ago(5 * 60), 'en', NOW)).toBe('5m ago');
    expect(formatRelativeTime(ago(3 * 3600), 'en', NOW)).toBe('3h ago');
    expect(formatRelativeTime(ago(2 * 86400), 'en', NOW)).toBe('2d ago');
    expect(formatRelativeTime(ago(2 * 86400), 'id', NOW)).toBe('2d lalu');
  });

  it('returns the localized short date for timestamps seven days old or older', () => {
    expect(formatRelativeTime(ago(7 * 86400), 'en', NOW)).toBe('3 Dec 2026');
    expect(formatRelativeTime(ago(7 * 86400), 'id', NOW)).toBe('3 Des 2026');
  });

  it('returns an empty string for an empty or unparseable timestamp', () => {
    expect(formatRelativeTime('', 'en', NOW)).toBe('');
    expect(formatRelativeTime('not-a-date', 'en', NOW)).toBe('');
  });
});
