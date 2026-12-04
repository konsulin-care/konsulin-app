import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const ledgerUrl = new URL('../../eslint-suppressions.json', import.meta.url);

/**
 * Asserts that an ESLint suppression ledger holds no entries.
 *
 * @param contents - Raw JSON text of the suppression ledger.
 * @throws When the ledger is not an object or holds at least one entry.
 */
function assertEmptyLedger(contents: string): void {
  const ledger: unknown = JSON.parse(contents);

  if (typeof ledger !== 'object' || ledger === null || Array.isArray(ledger)) {
    throw new TypeError('ESLint suppression ledger must be a JSON object');
  }

  const entries = Object.keys(ledger);

  if (entries.length > 0) {
    throw new Error(
      `ESLint suppression ledger must stay empty, found: ${entries.join(', ')}`
    );
  }
}

describe('eslint suppression ledger', () => {
  it('parses to an empty object', () => {
    const ledger: unknown = JSON.parse(readFileSync(ledgerUrl, 'utf8'));

    expect(ledger).toEqual({});
  });

  it('passes the guard when the ledger is empty', () => {
    expect(() => assertEmptyLedger('{}')).not.toThrow();
  });

  it('fails the guard when the ledger contains a single entry', () => {
    expect(() =>
      assertEmptyLedger(
        JSON.stringify({
          'src/components/sample.tsx': {
            'react/jsx-no-literals': { count: 1 }
          }
        })
      )
    ).toThrow(/must stay empty/);
  });
});
