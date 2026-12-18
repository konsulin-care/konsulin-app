'use client';

import { AppBar, PageHeading, useNavTitle } from '@/components/app-bar';
import { useTranslations } from '@/i18n';
import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import { researcherStudyStatus } from '@/utils/fhir/researcher-study-status';
import { localDateOf } from '@/utils/local-date';
import { useCallback, useState } from 'react';
import BatchTimeline from './batch-timeline';
import ManageHeader from './manage-header';
import { useManageFabAction } from './use-manage-fab-action';

/** Props of the manage-study view. */
export interface ManageStudyViewProps {
  /** Study with its batches and computed metadata. */
  study: ResearchStudyWithBatches;
  /** Reference date, yyyy-mm-dd. Defaults to the local date today. */
  today?: string;
  /** Present when one of the researcher's orgs collaborates on the study. */
  recruitmentOrganizationId?: string;
}

/**
 * Manage page for one researcher study: the header with its actions and the
 * batches timeline with its inline findings.
 *
 * The page registers its primary "Update study" action plus the "Export data"
 * secondary through the FAB context. The export action reveals a coming-soon
 * status line owned by this view.
 *
 * @param props - Study, optional reference date and recruitment organization.
 * @returns The manage-study view.
 */
export default function ManageStudyView({
  study,
  today,
  recruitmentOrganizationId
}: Readonly<ManageStudyViewProps>) {
  const t = useTranslations('research');
  const homeLabel = useNavTitle('/');
  const reference = today ?? localDateOf(new Date().toISOString());
  const status = researcherStudyStatus(study.study, study.batches, reference);
  const [showExportNotice, setShowExportNotice] = useState(false);

  const handleExport = useCallback(() => {
    setShowExportNotice(true);
  }, []);

  useManageFabAction({ studyId: study.study.id ?? '', onExport: handleExport });

  return (
    <div className='flex flex-col gap-6'>
      <AppBar
        subtitle={
          study.study.sponsor?.display ?? t('side_facts.run_by_fallback')
        }
        parents={[{ label: homeLabel, href: '/' }]}
      />
      <PageHeading>{study.study.title ?? ''}</PageHeading>
      <ManageHeader
        study={study}
        status={status}
        recruitmentOrganizationId={recruitmentOrganizationId}
      />
      {showExportNotice ? (
        <output className='text-muted-foreground block text-sm'>
          {t('manage.export_coming_soon')}
        </output>
      ) : null}
      <BatchTimeline study={study} today={reference} />
    </div>
  );
}
