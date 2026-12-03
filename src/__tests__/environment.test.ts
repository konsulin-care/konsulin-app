import { describe, expect, it } from 'vitest';

/**
 * Asserts that plain `.ts` tests run in the node project, not jsdom.
 *
 * @returns Nothing; throws when the DOM globals leak into the node project.
 */
describe('test environment', () => {
  it('runs plain .ts tests without DOM globals', () => {
    expect(typeof window).toBe('undefined');
    expect(typeof document).toBe('undefined');
  });
});
