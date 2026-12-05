import { describe, expect, it } from 'vitest';
import { createUseTranslationsMock } from './test-messages';

describe('createUseTranslationsMock', () => {
  it('resolves a dotted key from the requested namespace', () => {
    const t = createUseTranslationsMock()('research');

    expect(t('findings.locked')).toBe('Join this study to read its findings.');
  });

  it('throws naming the namespace and key when the catalog has no such key', () => {
    const t = createUseTranslationsMock()('research');

    expect(() => t('findings.not_a_real_key')).toThrow(
      'MISSING_MESSAGE in test: "research.findings.not_a_real_key" is not in src/messages/en/research.json'
    );
  });

  it('throws naming an unknown namespace instead of falling back', () => {
    const t = createUseTranslationsMock()('not-a-namespace');

    expect(() => t('any_key')).toThrow(
      'Unknown message namespace "not-a-namespace" in a test: no src/messages/en/not-a-namespace.json'
    );
  });
});
