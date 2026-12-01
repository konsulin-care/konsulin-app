import type { StudyProgress } from '@/utils/fhir/research';
import { describe, expect, it } from 'vitest';
import { resolveStudyAction } from '../study-action';

function progress(overrides: Partial<StudyProgress>): StudyProgress {
  return {
    study: { id: 's1' } as StudyProgress['study'],
    batches: [],
    currentBatch: null,
    completedCount: 0,
    totalCount: 0,
    isComplete: false,
    firstUncompletedQuestionnaireId: null,
    completedQuestionnaireIds: [],
    history: [],
    ...overrides
  };
}

const batch = {
  id: 'b1',
  start: '2026-01-01',
  end: '2026-01-31',
  questionnaireIds: ['phq2', 'gad7']
};

describe('resolveStudyAction', () => {
  it('returns join when not consented and pending when consented with unresolved progress', () => {
    expect(
      resolveStudyAction({ consented: false, progress: null, hasDraft: false })
    ).toEqual({ kind: 'join' });
    expect(
      resolveStudyAction({
        consented: false,
        progress: progress({ isComplete: true }),
        hasDraft: false
      })
    ).toEqual({ kind: 'join' });
    expect(
      resolveStudyAction({ consented: true, progress: null, hasDraft: false })
    ).toEqual({ kind: 'pending' });
    expect(
      resolveStudyAction({
        consented: true,
        progress: undefined,
        hasDraft: false
      })
    ).toEqual({ kind: 'pending' });
  });

  it('returns report when the current batch is complete and idle when there is no current batch', () => {
    expect(
      resolveStudyAction({
        consented: true,
        progress: progress({
          currentBatch: batch,
          isComplete: true,
          totalCount: 2
        }),
        hasDraft: false
      })
    ).toEqual({ kind: 'report' });

    expect(
      resolveStudyAction({
        consented: true,
        progress: progress({ currentBatch: null }),
        hasDraft: false
      })
    ).toEqual({ kind: 'idle' });

    expect(
      resolveStudyAction({
        consented: true,
        progress: progress({
          currentBatch: batch,
          firstUncompletedQuestionnaireId: null
        }),
        hasDraft: false
      })
    ).toEqual({ kind: 'idle' });
  });

  it('returns continue with the first uncompleted questionnaire when a questionnaire is completed or a draft exists, otherwise start', () => {
    expect(
      resolveStudyAction({
        consented: true,
        progress: progress({
          currentBatch: batch,
          completedCount: 1,
          firstUncompletedQuestionnaireId: 'gad7',
          completedQuestionnaireIds: ['phq2']
        }),
        hasDraft: false
      })
    ).toEqual({ kind: 'continue', questionnaireId: 'gad7' });

    expect(
      resolveStudyAction({
        consented: true,
        progress: progress({
          currentBatch: batch,
          firstUncompletedQuestionnaireId: 'phq2'
        }),
        hasDraft: true
      })
    ).toEqual({ kind: 'continue', questionnaireId: 'phq2' });

    expect(
      resolveStudyAction({
        consented: true,
        progress: progress({
          currentBatch: batch,
          firstUncompletedQuestionnaireId: 'phq2'
        }),
        hasDraft: false
      })
    ).toEqual({ kind: 'start', questionnaireId: 'phq2' });
  });
});
