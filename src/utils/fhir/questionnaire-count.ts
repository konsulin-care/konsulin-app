import type { QuestionnaireItem } from 'fhir/r4';

/** Item types that group or decorate content rather than ask a question. */
const NON_QUESTION_TYPES = new Set<string>(['group', 'display']);

/**
 * Count answerable questions in a questionnaire item tree.
 *
 * Recurses into nested items, skipping containers ('group', 'display') and
 * read-only items (scores, computed values).
 *
 * @param items - Questionnaire items to inspect.
 * @returns The number of answerable questions.
 */
export function countQuestions(items?: QuestionnaireItem[]): number {
  if (!items) return 0;
  let total = 0;
  for (const item of items) {
    const isQuestion =
      !NON_QUESTION_TYPES.has(item.type) && item.readOnly !== true;
    total += (isQuestion ? 1 : 0) + countQuestions(item.item);
  }
  return total;
}
