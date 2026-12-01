'use client';

import { dbGet, STORES } from '@/lib/indexeddb';
import { format } from 'date-fns';
import { useEffect, useState } from 'react';

/** Shape of an assessment draft record stored in IndexedDB. */
interface AssessmentDraftValue {
  response?: { id?: string } | null;
  batchEnd?: string | null;
}

/**
 * Decides whether a stored draft can be resumed for a research flow.
 *
 * A draft is resumable when it has a response that was not submitted yet
 * (`response.id` unset) and its research batch has not ended before today.
 *
 * @param draft - The stored draft record, or `null` when absent.
 * @param today - Today's date as `yyyy-MM-dd`.
 * @returns `true` when the draft may be resumed.
 */
function isResumableDraft(
  draft: AssessmentDraftValue | null,
  today: string
): boolean {
  if (!draft) return false;

  const hasResponse = draft.response != null;
  const isSubmitted =
    typeof draft.response?.id === 'string' && draft.response.id.length > 0;
  if (!hasResponse || isSubmitted) return false;

  const batchEnd = draft.batchEnd;
  if (typeof batchEnd !== 'string' || batchEnd.length === 0) return true;
  return batchEnd >= today;
}

/**
 * Reports whether resumable local draft data exists for a questionnaire.
 *
 * Reads the `assessment_drafts` store under `[ownerId, questionnaireId]` and
 * resolves to `true` only for an unsubmitted draft whose research batch is
 * still current. Missing records, a null questionnaire id and storage errors
 * all resolve to `false`.
 *
 * @param ownerId - Draft owner key (FHIR id or `''` for guests/patients).
 * @param questionnaireId - Questionnaire to look up, or `null` when unknown.
 * @returns `true` while a resumable draft exists.
 */
export function useHasAssessmentDraft(
  ownerId: string,
  questionnaireId: string | null
): boolean {
  const [hasDraft, setHasDraft] = useState(false);

  useEffect(() => {
    let active = true;

    const read = async () => {
      if (!questionnaireId) {
        setHasDraft(false);
        return;
      }

      try {
        const draft = await dbGet<AssessmentDraftValue>(
          STORES.assessmentDrafts,
          [ownerId, questionnaireId]
        );
        if (!active) return;
        setHasDraft(isResumableDraft(draft, format(new Date(), 'yyyy-MM-dd')));
      } catch (err: unknown) {
        console.warn('[IndexedDB]', err);
        if (active) setHasDraft(false);
      }
    };

    void read();

    return () => {
      active = false;
    };
  }, [ownerId, questionnaireId]);

  return hasDraft;
}
