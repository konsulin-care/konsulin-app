'use client';

import { AppBar, useNavTitle, type Crumb } from '@/components/app-bar';
import { useTranslations } from '@/i18n';

/** Props for the report page app bar. */
interface ReportAppBarProps {
  /** Study id from the report query string, or null when absent. */
  studyId: string | null;
  /** Title of the study, when resolved. */
  studyTitle?: string;
  /** Number of batches in the study's schedule. */
  batchCount: number;
}

/**
 * App bar for the research report page.
 *
 * Mirrors no title, shows a subtitle combining the report title with the
 * batch count when batches exist, and provides hierarchical navigation back
 * to the studies list and the study page. The back control always links up to
 * the study so it never returns to the last questionnaire.
 *
 * @param props - Study id, study title and batch count.
 * @returns The report app bar.
 */
export function ReportAppBar({
  studyId,
  studyTitle,
  batchCount
}: Readonly<ReportAppBarProps>) {
  const commonT = useTranslations('common');
  const headerT = useTranslations('page-header');
  const studiesLabel = useNavTitle('/studies', 'studies_title');
  const parents: Crumb[] = [{ label: studiesLabel, href: '/studies' }];

  if (studyId) {
    parents.push({
      label: studyTitle,
      href: `/study?id=${encodeURIComponent(studyId)}`
    });
  }

  const subtitle =
    batchCount > 0
      ? `${commonT('report.title')} · ${headerT('subtitle_batches', { count: batchCount })}`
      : undefined;

  return <AppBar subtitle={subtitle} parents={parents} backBehavior='up' />;
}
