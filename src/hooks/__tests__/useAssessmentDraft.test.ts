import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/indexeddb', () => ({
  STORES: { assessmentDrafts: 'assessment_drafts' },
  dbGet: vi.fn()
}));

import { dbGet, STORES } from '@/lib/indexeddb';
import { useHasAssessmentDraft } from '../useAssessmentDraft';

const dbGetMock = vi.mocked(dbGet);

/** Format a date offset from today as `yyyy-MM-dd`. */
function dayOffset(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

describe('useHasAssessmentDraft', () => {
  beforeEach(() => {
    dbGetMock.mockReset();
  });

  it('returns true for an unsubmitted draft of the questionnaire', async () => {
    dbGetMock.mockResolvedValue({
      ownerId: 'owner-1',
      questionnaireId: 'phq2',
      response: {},
      batchEnd: dayOffset(3)
    } as never);

    const { result } = renderHook(() =>
      useHasAssessmentDraft('owner-1', 'phq2')
    );

    await waitFor(() => expect(result.current).toBe(true));
    expect(dbGetMock).toHaveBeenCalledWith(STORES.assessmentDrafts, [
      'owner-1',
      'phq2'
    ]);
  });

  it('returns true when the draft has no batchEnd', async () => {
    dbGetMock.mockResolvedValue({
      ownerId: 'owner-1',
      questionnaireId: 'phq2',
      response: {}
    } as never);

    const { result } = renderHook(() =>
      useHasAssessmentDraft('owner-1', 'phq2')
    );

    await waitFor(() => expect(result.current).toBe(true));
  });

  it('returns false for a submitted copy', async () => {
    dbGetMock.mockResolvedValue({
      response: { id: 'qr-1' },
      batchEnd: dayOffset(3)
    } as never);

    const { result } = renderHook(() =>
      useHasAssessmentDraft('owner-1', 'phq2')
    );

    await waitFor(() => expect(dbGetMock).toHaveBeenCalled());
    expect(result.current).toBe(false);
  });

  it('returns false for an expired batch draft', async () => {
    dbGetMock.mockResolvedValue({
      response: {},
      batchEnd: dayOffset(-1)
    } as never);

    const { result } = renderHook(() =>
      useHasAssessmentDraft('owner-1', 'phq2')
    );

    await waitFor(() => expect(dbGetMock).toHaveBeenCalled());
    expect(result.current).toBe(false);
  });

  it('returns false when the record is missing', async () => {
    dbGetMock.mockResolvedValue(null);

    const { result } = renderHook(() =>
      useHasAssessmentDraft('owner-1', 'phq2')
    );

    await waitFor(() => expect(dbGetMock).toHaveBeenCalled());
    expect(result.current).toBe(false);
  });

  it('returns false for a null questionnaire id without reading storage', () => {
    const { result } = renderHook(() => useHasAssessmentDraft('owner-1', null));

    expect(result.current).toBe(false);
    expect(dbGetMock).not.toHaveBeenCalled();
  });

  it('returns false on storage errors', async () => {
    dbGetMock.mockRejectedValue(new Error('storage unavailable'));

    const { result } = renderHook(() =>
      useHasAssessmentDraft('owner-1', 'phq2')
    );

    await waitFor(() => expect(dbGetMock).toHaveBeenCalled());
    expect(result.current).toBe(false);
  });
});
