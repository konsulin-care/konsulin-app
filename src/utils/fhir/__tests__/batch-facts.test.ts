import { describe, expect, it } from 'vitest';
import { batchState, completionRate, daysUntil } from '../batch-facts';

describe('batchState', () => {
  const today = '2026-02-15';

  it('classifies a batch whose end is before the reference date as closed', () => {
    expect(batchState({ start: '2026-01-01', end: '2026-02-14' }, today)).toBe(
      'closed'
    );
  });

  it('classifies a batch that contains the reference date as open', () => {
    expect(batchState({ start: '2026-02-01', end: '2026-02-28' }, today)).toBe(
      'open'
    );
  });

  it('classifies a batch that starts after the reference date as upcoming', () => {
    expect(batchState({ start: '2026-03-01', end: '2026-03-31' }, today)).toBe(
      'upcoming'
    );
  });

  it('treats the first and last day of the window as open', () => {
    expect(batchState({ start: today, end: today }, today)).toBe('open');
  });
});

describe('daysUntil', () => {
  it('returns 0 for the reference date itself', () => {
    expect(daysUntil('2026-02-15', '2026-02-15')).toBe(0);
  });

  it('returns the whole day count until a later date', () => {
    expect(daysUntil('2026-02-15', '2026-02-20')).toBe(5);
    expect(daysUntil('2026-02-15', '2026-03-01')).toBe(14);
  });

  it('never returns a negative count for a past date', () => {
    expect(daysUntil('2026-02-15', '2026-02-01')).toBe(0);
  });
});

describe('completionRate', () => {
  it('returns the finished-over-responses percentage', () => {
    expect(completionRate(5, 7)).toBe(71);
    expect(completionRate(2, 3)).toBe(67);
    expect(completionRate(4, 4)).toBe(100);
  });

  it('returns 0 when no response finished', () => {
    expect(completionRate(0, 7)).toBe(0);
  });

  it('returns null when there are no responses', () => {
    expect(completionRate(0, 0)).toBeNull();
  });
});
