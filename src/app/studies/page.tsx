'use client';

import { AppBar, PageHeading, useNavTitle } from '@/components/app-bar';
import ContentWraper from '@/components/general/content-wraper';
import { useRuntimeConfig } from '@/components/general/runtime-config-provider';
import PageLayout from '@/components/page-layout';
import { ResearchQuote } from '@/components/research-quote';
import { useTranslations } from '@/i18n';
import { useResearchProgress } from '@/services/api/research';
import type { StudyProgress } from '@/utils/fhir/research';
import { sortCatalogue } from '@/utils/fhir/research-catalogue-order';
import { useMemo } from 'react';
import StudiesView from './studies-view';

/** Stable empty fallback so the memo input keeps a constant identity. */
const EMPTY_STUDIES: StudyProgress[] = [];

/**
 * All-studies route: the full active catalogue in Konsulin-first order.
 *
 * @returns The page shell with the catalogue view.
 */
export default function StudiesPage() {
  const { konsulinOrganizationId = '' } = useRuntimeConfig();
  const { data, isLoading, isError } = useResearchProgress();
  const t = useTranslations('page-header');
  const studies = data?.studies ?? EMPTY_STUDIES;
  const title = useNavTitle('/studies', 'studies_title');
  const subtitle = data
    ? t('subtitle_studies', { count: studies.length })
    : undefined;
  const catalogue = useMemo(
    () => sortCatalogue(studies, konsulinOrganizationId),
    [studies, konsulinOrganizationId]
  );

  return (
    <PageLayout variant='wide'>
      <AppBar subtitle={subtitle} />
      <ContentWraper className='pt-4'>
        <PageHeading className='px-4'>{title}</PageHeading>
        <ResearchQuote className='px-4' />
        <div className='px-4'>
          <StudiesView
            studies={catalogue}
            konsulinOrganizationId={konsulinOrganizationId}
            isLoading={isLoading}
            isError={isError}
          />
        </div>
      </ContentWraper>
    </PageLayout>
  );
}
