import { describe, expect, it } from 'vitest';
import {
  applyPoolChange,
  poolFromBatches,
  uniqueIds
} from '../questionnaire-pool';

describe('poolFromBatches', () => {
  it('returns each questionnaire id once in first-seen order', () => {
    expect(
      poolFromBatches([
        { questionnaireIds: ['a', 'b'] },
        { questionnaireIds: ['b', 'c', 'a'] },
        { questionnaireIds: ['d'] }
      ])
    ).toEqual(['a', 'b', 'c', 'd']);
  });

  it('returns an empty pool for no batches', () => {
    expect(poolFromBatches([])).toEqual([]);
  });
});

describe('uniqueIds', () => {
  it('dedupes while keeping first-seen order', () => {
    expect(uniqueIds(['b', 'a', 'b', 'c', 'a'])).toEqual(['b', 'a', 'c']);
  });

  it('returns an empty list for an empty input', () => {
    expect(uniqueIds([])).toEqual([]);
  });
});

describe('applyPoolChange', () => {
  const batches = [['a', 'b'], ['b', 'c'], ['d']];

  it('appends newly added ids to every unlocked batch', () => {
    expect(
      applyPoolChange({
        batches,
        previous: ['a', 'b', 'c', 'd'],
        next: ['a', 'b', 'c', 'd', 'e'],
        lockedIndices: []
      })
    ).toEqual([
      ['a', 'b', 'e'],
      ['b', 'c', 'e'],
      ['d', 'e']
    ]);
  });

  it('removes dropped ids from every unlocked batch', () => {
    expect(
      applyPoolChange({
        batches,
        previous: ['a', 'b', 'c', 'd'],
        next: ['a', 'b', 'd'],
        lockedIndices: []
      })
    ).toEqual([['a', 'b'], ['b'], ['d']]);
  });

  it('leaves locked batches unchanged', () => {
    expect(
      applyPoolChange({
        batches,
        previous: ['a', 'b', 'c', 'd'],
        next: ['a', 'c', 'd', 'e'],
        lockedIndices: [1]
      })
    ).toEqual([
      ['a', 'e'],
      ['b', 'c'],
      ['d', 'e']
    ]);
  });

  it('keeps other per-batch ids of unlocked batches as they were', () => {
    expect(
      applyPoolChange({
        batches: [['z', 'a', 'b']],
        previous: ['a', 'b'],
        next: ['a'],
        lockedIndices: []
      })
    ).toEqual([['z', 'a']]);
  });

  it('does not duplicate ids already present in an unlocked batch', () => {
    expect(
      applyPoolChange({
        batches: [['a', 'b'], ['b']],
        previous: ['a'],
        next: ['a', 'b'],
        lockedIndices: []
      })
    ).toEqual([['a', 'b'], ['b']]);
  });

  it('returns new arrays without mutating the input', () => {
    const input = [['a', 'b']];
    const result = applyPoolChange({
      batches: input,
      previous: ['a', 'b'],
      next: ['a'],
      lockedIndices: []
    });
    expect(input).toEqual([['a', 'b']]);
    expect(result).not.toBe(input);
    expect(result[0]).not.toBe(input[0]);
  });
});
