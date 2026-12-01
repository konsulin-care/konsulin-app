'use client';

import { useFab } from '@/context/fabContext';
import { useTranslations } from '@/i18n';
import type { StudyProgress } from '@/utils/fhir/research';
import { Share2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import type { StudyAction } from './study-action';

export interface UseStudyFabActionParams {
  /** Study progress backing the page, or null while it is unknown. */
  data: StudyProgress | null;
  /** Resolved action for the current viewer. */
  action: StudyAction;
  /** Whether the viewer runs the study. */
  isLead: boolean;
  /** Whether the study no longer accepts participation. */
  isClosed: boolean;
  /** Starts or resumes participation in the study. */
  participate: (data: StudyProgress | null) => void;
  /** Shares the study link. */
  share: () => void | Promise<void>;
}

/**
 * Registers the study page action in the FAB context.
 *
 * Leads and closed studies get Share as the sole primary. Other viewers get an
 * action derived from their participation state: join opens the consent,
 * pending is disabled until progress resolves, start/continue open the
 * assessment, report opens the report, and idle offers Share only. Share is the
 * secondary for every actionable state. The action is cleared on unmount.
 *
 * @param params - Study progress, resolved action, viewer state, and handlers.
 */
export function useStudyFabAction({
  data,
  action,
  isLead,
  isClosed,
  participate,
  share
}: UseStudyFabActionParams): void {
  const { dispatch } = useFab();
  const t = useTranslations('research');
  const router = useRouter();

  useEffect(() => {
    const shareAction = {
      label: t('share_default_label'),
      icon: Share2,
      onAction: share
    };

    if (data === null || isLead || isClosed) {
      dispatch({
        type: 'SET_ACTION',
        config: { ...shareAction }
      });
      return () => dispatch({ type: 'SET_ACTION', config: null });
    }

    const studyId = data.study.id ?? '';
    const questionnaireId = action.questionnaireId;
    const assessmentHref = `/assessments?id=${questionnaireId}&study=${studyId}`;

    switch (action.kind) {
      case 'join': {
        dispatch({
          type: 'SET_ACTION',
          config: {
            label: t('take_part.button'),
            onAction: () => participate(data),
            secondary: [shareAction]
          }
        });
        break;
      }
      case 'pending': {
        dispatch({
          type: 'SET_ACTION',
          config: {
            label: t('take_part.start'),
            onAction: () => {},
            disabled: true,
            secondary: [shareAction]
          }
        });
        break;
      }
      case 'start': {
        dispatch({
          type: 'SET_ACTION',
          config: {
            label: t('take_part.start'),
            onAction: () => router.push(assessmentHref),
            secondary: [shareAction]
          }
        });
        break;
      }
      case 'continue': {
        dispatch({
          type: 'SET_ACTION',
          config: {
            label: t('take_part.resume'),
            onAction: () => router.push(assessmentHref),
            secondary: [shareAction]
          }
        });
        break;
      }
      case 'report': {
        dispatch({
          type: 'SET_ACTION',
          config: {
            label: t('take_part.see_report'),
            onAction: () => router.push(`/report?id=${studyId}`),
            secondary: [shareAction]
          }
        });
        break;
      }
      default: {
        dispatch({ type: 'SET_ACTION', config: { ...shareAction } });
        break;
      }
    }

    return () => dispatch({ type: 'SET_ACTION', config: null });
  }, [
    action.kind,
    action.questionnaireId,
    data,
    dispatch,
    isClosed,
    isLead,
    participate,
    router,
    share,
    t
  ]);
}
