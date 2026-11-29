'use client';

import { useTranslations } from '@/i18n';
import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import { researcherStudyStatus } from '@/utils/fhir/researcher-study-status';
import { localDateOf } from '@/utils/local-date';
import { useCallback, useState } from 'react';
import BatchTimeline from './batch-timeline';
import FindingDrawer from './finding-drawer';
import ManageHeader from './manage-header';
import { useManageFabAction } from './use-manage-fab-action';

/** Props of the manage-study view. */
export interface ManageStudyViewProps {
  /** Study with its batches and computed metadata. */
  study: ResearchStudyWithBatches;
  /** Reference date, yyyy-mm-dd. Defaults to the local date today. */
  today?: string;
}

/** State of the single findable drawer of the manage page. */
interface DrawerState {
  /** Whether the drawer is visible. */
  open: boolean;
  /** Batch preselected in the drawer, absent when the batch is picked inside. */
  batchId?: string;
}

/** Drawer state before any interaction. */
const CLOSED: DrawerState = { open: false };

/**
 * Manage page for one researcher study: the header with its actions, the
 * batches timeline with its inline findings, and the finding drawer.
 *
 * The page registers its primary "Update study" action plus the "Export data"
 * secondary through the FAB context. The export action reveals a coming-soon
 * status line owned by this view.
 *
 * @param props - Study and optional reference date.
 * @returns The manage-study view.
 */
export default function ManageStudyView({
  study,
  today
}: Readonly<ManageStudyViewProps>) {
  const t = useTranslations('research');
  const reference = today ?? localDateOf(new Date().toISOString());
  const status = researcherStudyStatus(study.study, study.batches, reference);
  const [drawer, setDrawer] = useState<DrawerState>(CLOSED);
  const [showExportNotice, setShowExportNotice] = useState(false);

  const closeDrawer = () => setDrawer(CLOSED);
  const handleExport = useCallback(() => {
    setShowExportNotice(true);
  }, []);

  useManageFabAction({ studyId: study.study.id ?? '', onExport: handleExport });

  return (
    <div className='flex flex-col gap-6'>
      <ManageHeader study={study} status={status} />
      {showExportNotice ? (
        <p role='status' className='text-muted-foreground text-sm'>
          {t('manage.export_coming_soon')}
        </p>
      ) : null}
      <BatchTimeline
        study={study}
        today={reference}
        onWrite={batchId => setDrawer({ open: true, batchId })}
      />
      <FindingDrawer
        study={study}
        open={drawer.open}
        onClose={closeDrawer}
        batchId={drawer.batchId}
        today={reference}
      />
    </div>
  );
}
