import type { QuestionnaireResponse } from 'fhir/r4';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_REGISTRY } from '../instruments';
import { PHQ_2 as PHQ_2_DEFINITION } from '../instruments/phq-2';
import { WHO_5 as WHO_5_DEFINITION } from '../instruments/who-5';
import { interpret, keysFor } from '../interpret';
import { INSTRUMENT_SYSTEM, type InstrumentCoding } from '../types';

const PHQ_2: InstrumentCoding = { system: INSTRUMENT_SYSTEM, code: 'phq-2' };
const WHO_5: InstrumentCoding = { system: INSTRUMENT_SYSTEM, code: 'who-5' };

const LOCALES = ['en', 'id'] as const;

/**
 * Build a response carrying a PHQ-2 score.
 *
 * @param score - Score placed under the score-dimension.
 * @returns A minimal QuestionnaireResponse matching the live structure.
 */
function response(score: number): QuestionnaireResponse {
  return {
    resourceType: 'QuestionnaireResponse',
    status: 'completed',
    item: [
      {
        linkId: 'interpretation',
        item: [
          {
            linkId: 'score-dimension',
            item: [{ linkId: 'score', answer: [{ valueInteger: score }] }]
          }
        ]
      }
    ]
  };
}

/**
 * Build a response carrying a score under an arbitrary scale linkId.
 *
 * @param linkId - Scale linkId carrying the score answer.
 * @param score - Score placed under the given linkId.
 * @returns A minimal QuestionnaireResponse matching the live structure.
 */
function responseWith(linkId: string, score: number): QuestionnaireResponse {
  return {
    resourceType: 'QuestionnaireResponse',
    status: 'completed',
    item: [
      {
        linkId: 'interpretation',
        item: [
          {
            linkId: 'score-dimension',
            item: [{ linkId, answer: [{ valueInteger: score }] }]
          }
        ]
      }
    ]
  };
}

/**
 * Read a message namespace JSON file for a locale.
 *
 * @param locale - Locale directory name under src/messages.
 * @param namespace - Namespace file name without extension.
 * @returns Parsed message object.
 */
function readNamespace(
  locale: string,
  namespace: string
): Record<string, unknown> {
  const file = path.resolve(
    process.cwd(),
    'src/messages',
    locale,
    `${namespace}.json`
  );
  return JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
}

/**
 * Resolve a dot-separated message key inside a nested message object.
 *
 * @param messages - Parsed nested message object.
 * @param key - Dot-separated key path.
 * @returns The resolved value, or undefined when any segment is missing.
 */
function resolve(messages: Record<string, unknown>, key: string): unknown {
  let current: unknown = messages;
  for (const segment of key.split('.')) {
    if (current === null || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}

describe('PHQ-2 instrument', () => {
  it('resolves the phq-2 coding to the definition', () => {
    const definition = DEFAULT_REGISTRY.get(PHQ_2);
    expect(definition).toMatchObject({
      code: 'phq-2',
      version: '1'
    });
    expect(definition?.scales[0]).toMatchObject({
      linkId: 'score',
      min: 0,
      max: 6
    });
  });

  it.each([
    [0, 'low'],
    [1, 'low'],
    [2, 'low'],
    [3, 'elevated'],
    [4, 'elevated'],
    [5, 'elevated'],
    [6, 'elevated']
  ])('maps score %i to band %s', (score, band) => {
    const result = interpret(response(score), PHQ_2, DEFAULT_REGISTRY);
    expect(result?.scales[0]).toMatchObject({
      linkId: 'score',
      value: score,
      band
    });
  });

  it.each(LOCALES)('has non-empty phq-2 copy in %s', locale => {
    const messages = readNamespace(locale, 'interpretation');
    const missing = keysFor(PHQ_2_DEFINITION).filter(key => {
      const value = resolve(messages, key);
      return typeof value !== 'string' || value.trim().length === 0;
    });

    expect(missing, `Missing or empty keys in ${locale}`).toEqual([]);
  });
});

describe('WHO-5 instrument', () => {
  it('resolves the who-5 coding to the definition', () => {
    const definition = DEFAULT_REGISTRY.get(WHO_5);
    expect(definition).toMatchObject({
      code: 'who-5',
      version: '1'
    });
    expect(definition?.scales[0]).toMatchObject({
      linkId: 'total',
      min: 0,
      max: 25
    });
  });

  it.each([
    [0, 'poor'],
    [4, 'poor'],
    [7, 'poor'],
    [8, 'reduced'],
    [12, 'reduced'],
    [13, 'good'],
    [20, 'good'],
    [25, 'good']
  ])('maps score %i to band %s', (score, band) => {
    const result = interpret(
      responseWith('total', score),
      WHO_5,
      DEFAULT_REGISTRY
    );
    expect(result?.scales[0]).toMatchObject({
      linkId: 'total',
      value: score,
      band
    });
  });

  it.each(LOCALES)('has non-empty who-5 copy in %s', locale => {
    const messages = readNamespace(locale, 'interpretation');
    const missing = keysFor(WHO_5_DEFINITION).filter(key => {
      const value = resolve(messages, key);
      return typeof value !== 'string' || value.trim().length === 0;
    });

    expect(missing, `Missing or empty keys in ${locale}`).toEqual([]);
  });
});
