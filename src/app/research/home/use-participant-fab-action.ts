'use client';

import type { ActionConfig } from '@/components/fab/types';
import { useFab } from '@/context/fabContext';
import { useTranslations } from '@/i18n';
import type { QuestionnaireInfo } from '@/services/api/questionnaire-info';
import type { StudyProgress } from '@/utils/fhir/research';
import type { UpNextItem } from '@/utils/fhir/research-queue';
import { Play, Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';

/** Props of the participant home FAB action hook. */
export interface UseParticipantFabActionProps {
  /** Up next queue of the participant home, in display order. */
  queue: readonly UpNextItem[];
  /** Called with the lead study and questionnaire id of the queue head. */
  onStart: (study: StudyProgress, questionnaireId: string) => void;
  /** Resolved questionnaire metadata, used for the duration in the label. */
  titleMap?: ReadonlyMap<string, QuestionnaireInfo>;
}

/**
 * Registers the participant home primary action with the FAB context: "Start"
 * for the head of the up next queue, "Browse studies" otherwise. The action is
 * cleared when the home unmounts.
 *
 * @param props - Up next queue, start handler and optional questionnaire info.
 */
export function useParticipantFabAction({
  queue,
  onStart,
  titleMap
}: Readonly<UseParticipantFabActionProps>): void {
  const { dispatch } = useFab();
  const t = useTranslations('research');
  const router = useRouter();
  const lead = queue[0] ?? null;
  const minutes = lead
    ? (titleMap?.get(lead.questionnaireId)?.durationMinutes ?? null)
    : null;

  // Stable refs so changing callback identities do not re-run the effect.
  const tRef = useRef(t);
  tRef.current = t;
  const onStartRef = useRef(onStart);
  onStartRef.current = onStart;
  const routerRef = useRef(router);
  routerRef.current = router;

  useEffect(() => {
    const config: ActionConfig = lead
      ? {
          label:
            minutes === null
              ? tRef.current('up_next.start')
              : tRef.current('up_next.start_minutes', { minutes }),
          icon: Play,
          onAction: () =>
            onStartRef.current(lead.leadStudy, lead.questionnaireId)
        }
      : {
          label: tRef.current('up_next.browse'),
          icon: Search,
          onAction: () => routerRef.current.push('/studies')
        };

    dispatch({ type: 'SET_ACTION', config });

    return () => {
      dispatch({ type: 'SET_ACTION', config: null });
    };
  }, [dispatch, lead, minutes]);
}
