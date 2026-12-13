import type { QuestionnaireInfo } from '@/services/api/questionnaire-info';
import type { ResearchBatch, StudyProgress } from '@/utils/fhir/research';
import { renderHook } from '@testing-library/react';
import type { ResearchStudy } from 'fhir/r4';
import { describe, expect, it, vi } from 'vitest';
import {
  buildAnswerPlan,
  useStudyProfileViewModel
} from '../use-study-profile-view-model';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('@/services/api/questionnaire-info', () => ({
  useQuestionnaireTitles: () => ({ data: new Map() })
}));

vi.mock('@/services/api/study-parties', () => ({
  useStudyCollaboratorNames: () => ({ data: [] })
}));

/** Builds one batch fixture. */
function makeBatch(id: string, questionnaireIds: string[]): ResearchBatch {
  return {
    id,
    start: '2026-01-01',
    end: '2026-01-31',
    questionnaireIds
  };
}

/** Builds the study shape the answer plan needs. */
function makeProgress(
  batches: ResearchBatch[],
  currentBatch: ResearchBatch | null
): Pick<StudyProgress, 'batches' | 'currentBatch'> {
  return { batches, currentBatch };
}

const TITLES: ReadonlyMap<string, QuestionnaireInfo> = new Map([
  ['phq2', { title: 'PHQ-2', durationMinutes: 3 }],
  ['gad2', { title: 'GAD-2', durationMinutes: 4 }],
  ['who5', { title: 'WHO-5', durationMinutes: 5 }]
]);

describe('buildAnswerPlan', () => {
  it('lists only the current batch questionnaires with per-item minutes', () => {
    const first = makeBatch('b1', ['phq2']);
    const second = makeBatch('b2', ['gad2', 'who5']);

    const plan = buildAnswerPlan(makeProgress([first, second], second), TITLES);

    expect(plan.questionnaires).toEqual([
      { id: 'gad2', title: 'GAD-2', minutes: 4 },
      { id: 'who5', title: 'WHO-5', minutes: 5 }
    ]);
    expect(plan.minutes).toBe(9);
    expect(plan.answerBatch).toEqual({ index: 2, total: 2 });
  });

  it('falls back to the first batch when no batch is open today', () => {
    const first = makeBatch('b1', ['phq2']);
    const second = makeBatch('b2', ['gad2']);

    const plan = buildAnswerPlan(makeProgress([first, second], null), TITLES);

    expect(plan.questionnaires.map(entry => entry.id)).toEqual(['phq2']);
    expect(plan.answerBatch).toEqual({ index: 1, total: 2 });
  });

  it('omits answerBatch for a single-batch study', () => {
    const only = makeBatch('b1', ['phq2', 'gad2']);

    const plan = buildAnswerPlan(makeProgress([only], null), TITLES);

    expect(plan.questionnaires.map(entry => entry.id)).toEqual([
      'phq2',
      'gad2'
    ]);
    expect(plan.minutes).toBe(7);
    expect(plan.answerBatch).toBeUndefined();
  });

  it('falls back to the id when a title is unknown', () => {
    const only = makeBatch('b1', ['unknown']);

    const plan = buildAnswerPlan(makeProgress([only], only), TITLES);

    expect(plan.questionnaires).toEqual([
      { id: 'unknown', title: 'unknown', minutes: undefined }
    ]);
    expect(plan.minutes).toBeUndefined();
  });
});

describe('useStudyProfileViewModel', () => {
  it('returns the objective names after the first as extraQuestions', () => {
    const study: ResearchStudy = {
      resourceType: 'ResearchStudy',
      status: 'active',
      title: 'Sleep and mood',
      objective: [
        { name: 'Does sleep change mood?' },
        { name: 'How long does the effect last?' },
        { name: 'Do naps help?' }
      ]
    };
    const progress: StudyProgress = {
      study,
      batches: [],
      currentBatch: null,
      completedCount: 0,
      totalCount: 0,
      isComplete: false,
      firstUncompletedQuestionnaireId: null,
      completedQuestionnaireIds: [],
      history: []
    };

    const { result } = renderHook(() => useStudyProfileViewModel(progress, ''));

    expect(result.current.question).toBe('Does sleep change mood?');
    expect(result.current.extraQuestions).toEqual([
      'How long does the effect last?',
      'Do naps help?'
    ]);
  });
});
