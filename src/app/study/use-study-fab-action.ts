'use client';

import { useFab } from '@/context/fabContext';
import { useTranslations } from '@/i18n';
import type { StudyProgress } from '@/utils/fhir/research';
import { Share2 } from 'lucide-react';
import { useEffect } from 'react';

export interface UseStudyFabActionParams {
  /** Study progress backing the page, or null while it is unknown. */
  data: StudyProgress | null;
  /** Whether the viewer runs the study. */
  isLead: boolean;
  /** Whether the study no longer accepts participation. */
  isClosed: boolean;
  /** Whether the viewer already consented to the study. */
  consented: boolean;
  /** Starts or resumes participation in the study. */
  participate: (data: StudyProgress | null) => void;
  /** Shares the study link. */
  share: () => void | Promise<void>;
}

/**
 * Registers the study page action in the FAB context.
 *
 * Viewers who are neither the lead nor on a closed study get Take part, or
 * Start once consented, with Share as a secondary. Leads and closed studies
 * get Share as the sole primary. The action is cleared on unmount.
 *
 * @param params - Study progress, viewer state, and participate/share handlers.
 */
export function useStudyFabAction({
  data,
  isLead,
  isClosed,
  consented,
  participate,
  share
}: UseStudyFabActionParams): void {
  const { dispatch } = useFab();
  const t = useTranslations('research');

  useEffect(() => {
    if (data === null || isLead || isClosed) {
      dispatch({
        type: 'SET_ACTION',
        config: {
          label: t('share_default_label'),
          icon: Share2,
          onAction: share
        }
      });
      return () => dispatch({ type: 'SET_ACTION', config: null });
    }

    dispatch({
      type: 'SET_ACTION',
      config: {
        label: consented ? t('take_part.start') : t('take_part.button'),
        onAction: () => participate(data),
        secondary: [
          {
            label: t('share_default_label'),
            icon: Share2,
            onAction: share
          }
        ]
      }
    });
    return () => dispatch({ type: 'SET_ACTION', config: null });
  }, [consented, data, dispatch, isClosed, isLead, participate, share, t]);
}
