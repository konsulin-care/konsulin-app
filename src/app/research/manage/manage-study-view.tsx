'use client';

import { Button } from '@/components/ui/button';
import { useTranslations } from '@/i18n';
import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import { researcherStudyStatus } from '@/utils/fhir/researcher-study-status';
import { localDateOf } from '@/utils/local-date';
import { useState } from 'react';
import BatchTimeline from './batch-timeline';
import FindingDrawer from './finding-drawer';
import ManageHeader from './manage-header';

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
 * "Post finding" action and the batches timeline.
 *
 * A single finding drawer serves the action button and every timeline row; the
 * view owns its open state and the preselected batch.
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
  const hasStartedBatch = study.batches.some(batch => batch.start <= reference);

  const closeDrawer = () => setDrawer(CLOSED);

  return (
    <div className='flex flex-col gap-6'>
      <ManageHeader study={study} status={status} />
      <Button
        type='button'
        variant='action'
        disabled={!hasStartedBatch}
        onClick={() => setDrawer({ open: true })}
      >
        {t('manage.post_finding')}
      </Button>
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
