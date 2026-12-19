'use client';

import { AppBar, useNavTitle } from '@/components/app-bar';
import ContentWraper from '@/components/general/content-wraper';
import { Skeleton } from '@/components/ui/skeleton';
import { Roles } from '@/constants/roles';
import { useAuth } from '@/context/auth/authContext';
import { useTranslations } from '@/i18n';
import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import { useResearcherDashboard } from '@/services/api/researcher';
import type { ResearcherRole } from '@/services/api/researcher-roles';
import { useResearcherRoles } from '@/services/api/researcher-roles';
import { pickRecruitmentOrganization } from '@/utils/research-recruitment';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo } from 'react';
import ManageStudyView from './manage-study-view';

/**
 * Skeleton shown while the researcher dashboard data is loading.
 *
 * @returns The placeholder layout.
 */
function ManageSkeleton() {
  const t = useTranslations('research');

  return (
    <div
      aria-label={t('loading_label')}
      className='flex flex-col gap-6'
      data-testid='manage-skeleton'
    >
      <Skeleton className='h-8 w-64' />
      <div className='grid gap-6 lg:grid-cols-3'>
        <Skeleton className='h-40 lg:col-span-2' />
        <Skeleton className='h-40' />
      </div>
    </div>
  );
}

/** Centered responsive container shared by every manage page state. */
const CONTAINER_CLASS = 'mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8';

/**
 * Resolves the recruitment organization id for the selected study.
 *
 * @param study - Selected study, or null when it is not found.
 * @param roles - The researcher's roles.
 * @returns The raw organization id, or undefined when none collaborates.
 */
function recruitmentOrganizationFor(
  study: ResearchStudyWithBatches | null,
  roles: ResearcherRole[]
): string | undefined {
  return study ? pickRecruitmentOrganization(study.study, roles) : undefined;
}

/**
 * Renders the manage page body for the loading, not-found, or loaded state.
 *
 * @param props - Loading flag, selected study, requested id and org id.
 * @returns The matching body content.
 */
function ManageContent({
  loading,
  study,
  studyId,
  recruitmentOrganizationId
}: {
  loading: boolean;
  study: ResearchStudyWithBatches | null;
  studyId: string | null;
  recruitmentOrganizationId: string | undefined;
}) {
  const t = useTranslations('research');

  if (loading) {
    return <ManageSkeleton />;
  }

  if (!study) {
    return (
      <div className='flex flex-col gap-1'>
        <p className='text-foreground text-sm'>{t('manage.not_found')}</p>
        <p className='text-muted-foreground text-xs'>{studyId}</p>
      </div>
    );
  }

  return (
    <ManageStudyView
      study={study}
      recruitmentOrganizationId={recruitmentOrganizationId}
    />
  );
}

/**
 * Manage page for a single researcher study, selected by the `id` query
 * parameter. Researcher-only: other roles are sent back to the home page.
 *
 * @returns The manage page, or null while auth is loading.
 */
export default function ManagePage() {
  const homeLabel = useNavTitle('/');
  const router = useRouter();
  const searchParams = useSearchParams();
  const { state: authState, isLoading } = useAuth();
  const studyId = searchParams.get('id');

  const role = authState?.userInfo?.role_name;
  const isResearcher = role === Roles.Researcher;
  const fhirId = authState?.userInfo?.fhirId;

  const { data, isLoading: isDashboardLoading } = useResearcherDashboard(
    isResearcher ? fhirId : undefined,
    { includeParticipantTotal: false }
  );
  const { data: researcherRoles = [] } = useResearcherRoles(fhirId);

  useEffect(() => {
    if (!isLoading && !isResearcher) {
      router.push('/');
    }
  }, [isLoading, isResearcher, router]);

  const study = useMemo(
    () => data?.studies.find(entry => entry.study.id === studyId) ?? null,
    [data, studyId]
  );

  const recruitmentOrganizationId = recruitmentOrganizationFor(
    study,
    researcherRoles
  );

  if (isLoading || !isResearcher) {
    return null;
  }

  const loading = isDashboardLoading || !data;
  const showFallbackBar = loading || !study;

  return (
    <>
      {showFallbackBar ? (
        <AppBar parents={[{ label: homeLabel, href: '/' }]} />
      ) : null}
      <ContentWraper className='pt-4'>
        <div data-testid='manage-container' className={CONTAINER_CLASS}>
          <ManageContent
            loading={loading}
            study={study}
            studyId={studyId}
            recruitmentOrganizationId={recruitmentOrganizationId}
          />
        </div>
      </ContentWraper>
    </>
  );
}
