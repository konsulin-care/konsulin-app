'use client';

import type { ActionConfig } from '@/components/fab/types';
import { useFab } from '@/context/fabContext';
import { useTranslations } from '@/i18n';
import { Download, Pencil } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** Props of the manage page FAB action hook. */
export interface UseManageFabActionProps {
  /** Identifier of the managed study. */
  studyId: string;
  /** Called by the "Export data" secondary action. */
  onExport: () => void;
}

/**
 * Registers the manage page primary action and its secondary export action
 * with the FAB context, and clears the action when the page unmounts.
 *
 * The primary routes to the study edit page on its title step; the secondary
 * delegates to the caller so the page can own the export coming-soon state.
 *
 * @param props - Study id and export handler.
 */
export function useManageFabAction({
  studyId,
  onExport
}: Readonly<UseManageFabActionProps>): void {
  const t = useTranslations('research');
  const { dispatch } = useFab();
  const router = useRouter();

  useEffect(() => {
    const config: ActionConfig = {
      label: t('manage.update_study'),
      icon: Pencil,
      onAction: () => {
        router.push(`/research/edit?id=${studyId}&page=title`);
      },
      secondary: [
        {
          label: t('manage.export_action'),
          icon: Download,
          onAction: onExport
        }
      ]
    };

    dispatch({ type: 'SET_ACTION', config });

    return () => {
      dispatch({ type: 'SET_ACTION', config: null });
    };
  }, [dispatch, onExport, router, studyId, t]);
}
