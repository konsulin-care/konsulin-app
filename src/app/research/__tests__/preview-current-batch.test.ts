import { pickCurrentBatch } from '@/app/research/preview-current-batch';
import { describe, expect, it } from 'vitest';

interface Period {
  name: string;
  start: string;
  end: string;
}

/** Builds a named batch period for the picker tests. */
function period(name: string, start: string, end: string): Period {
  return { name, start, end };
}

const PAST = period('past', '2026-01-01', '2026-01-31');
const OPEN = period('open', '2026-02-01', '2026-02-28');
const UPCOMING = period('upcoming', '2026-03-01', '2026-03-31');

describe('pickCurrentBatch', () => {
  it('returns the batch open today', () => {
    const picked = pickCurrentBatch([PAST, OPEN, UPCOMING], '2026-02-14');

    expect(picked?.batch).toEqual(OPEN);
    expect(picked?.index).toBe(1);
  });

  it('treats both batch edges as open', () => {
    expect(pickCurrentBatch([OPEN], '2026-02-01')?.batch).toEqual(OPEN);
    expect(pickCurrentBatch([OPEN], '2026-02-28')?.batch).toEqual(OPEN);
  });

  it('returns the earliest upcoming batch when none is open', () => {
    const later = period('later', '2026-04-01', '2026-04-30');
    const picked = pickCurrentBatch([PAST, UPCOMING, later], '2026-02-15');

    expect(picked?.batch).toEqual(UPCOMING);
    expect(picked?.index).toBe(1);
  });

  it('returns the earliest upcoming batch regardless of list order', () => {
    const picked = pickCurrentBatch(
      [period('later', '2026-04-01', '2026-04-30'), UPCOMING],
      '2026-02-15'
    );

    expect(picked?.batch).toEqual(UPCOMING);
    expect(picked?.index).toBe(1);
  });

  it('returns the first batch when every batch has ended', () => {
    const picked = pickCurrentBatch(
      [PAST, period('older', '2025-01-01', '2025-01-31')],
      '2026-05-01'
    );

    expect(picked?.batch).toEqual(PAST);
    expect(picked?.index).toBe(0);
  });

  it('returns undefined for no batches', () => {
    expect(pickCurrentBatch([], '2026-02-14')).toBeUndefined();
  });
});
