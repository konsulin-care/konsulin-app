'use client';

import { CollectiveGoal } from '@/app/research/collective-goal';
import ContentWraper from '@/components/general/content-wraper';
import PageLayout from '@/components/page-layout';
import { useAuth } from '@/context/auth/authContext';
import { useTranslations } from '@/i18n';
import { readAnonymousSessionExpiry } from '@/services/anonymous-session';
import { useResearchProgress } from '@/services/api/research';
import {
  batchLabel,
  latestResponsesByQuestionnaire,
  trendForQuestionnaire
} from '@/utils/fhir/report';
import {
  getNextBatch,
  nextBatchWithQuestionnaire
} from '@/utils/fhir/research-schedule';
import { guestClaimDeadline } from '@/utils/guest-claim-deadline';
import { ClipboardList, FileQuestion } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';

import { GuestExitGuard } from './guest-exit-guard';
import { ReportAppBar } from './report-app-bar';
import { ReportFab } from './report-fab';
import { ReportHero } from './report-hero';
import { ReportJumpChips } from './report-jump-chips';
import { ReportSaveCard } from './report-save-card';
import { ReportSkeleton } from './report-skeleton';
import { ReportTrail } from './report-trail';
import { ResultCard } from './result-card';
import { useReportData, type ReportData } from './use-report-data';

/** Centered empty-state block shared by the report's missing-data branches. */
function ReportEmptyState({
  testId,
  icon,
  message
}: Readonly<{ testId: string; icon: ReactNode; message: string }>) {
  return (
    <div
      data-testid={testId}
      className='flex min-h-[300px] flex-col items-center justify-center text-center'
    >
      {icon}
      <p className='text-muted-foreground text-sm'>{message}</p>
    </div>
  );
}

/** Props for the report's two-column content grid. */
interface ReportGridProps {
  data: ReportData;
  isGuest: boolean;
  isConsented: boolean;
  deadline: number | null;
}

/**
 * Report content grid: the main questionnaire column and the side column.
 *
 * Kept as its own component so the JSX depth of the page shell stays within
 * the project's `react/jsx-max-depth` limit.
 *
 * @param props - Report data, guest flag, consent flag and claim deadline.
 * @returns The report's two-column content grid.
 */
function ReportGrid({
  data,
  isGuest,
  isConsented,
  deadline
}: Readonly<ReportGridProps>) {
  const t = useTranslations('common');
  const {
    studyId,
    study,
    completedVisit,
    titleMap,
    responses,
    today,
    buckets,
    studyResponses,
    stats,
    latestBatchByQuestionnaire,
    sortedBatches
  } = data;

  if (!studyId || !study || !responses) return null;

  const prefix = (index: number) => t('report.batch_prefix', { index });
  const latest = [...latestResponsesByQuestionnaire(studyResponses)];
  const jumpItems = latest.map(([questionnaireId]) => ({
    questionnaireId,
    title: titleMap.get(questionnaireId)?.title ?? questionnaireId.toUpperCase()
  }));
  const nextBatch = getNextBatch(sortedBatches, today);

  return (
    <div
      data-testid='report-content'
      className='grid gap-6 lg:grid-cols-3 2xl:grid-cols-[minmax(0,1fr)_400px]'
    >
      <div className='flex flex-col gap-4 lg:col-span-2 2xl:col-span-1'>
        <ReportHero
          studyId={studyId}
          studyTitle={study.study.title}
          completed={completedVisit}
          today={today}
          batches={study.batches}
          buckets={buckets}
        />

        <ReportJumpChips items={jumpItems} />

        {latest.map(([questionnaireId, response]) => {
          const info = titleMap.get(questionnaireId);
          const trend = trendForQuestionnaire(
            questionnaireId,
            buckets,
            sortedBatches,
            prefix
          );
          const latestBatchId = latestBatchByQuestionnaire.get(questionnaireId);
          const latestBatch = latestBatchId
            ? sortedBatches.find(batch => batch.id === latestBatchId)
            : undefined;
          const compareBatch = latestBatch
            ? nextBatchWithQuestionnaire(
                sortedBatches,
                questionnaireId,
                latestBatch.start
              )
            : null;
          return (
            <ResultCard
              key={questionnaireId}
              questionnaireId={questionnaireId}
              title={info?.title ?? questionnaireId.toUpperCase()}
              response={response}
              instrument={info?.instrument ?? null}
              trend={trend}
              baselineCompareLabel={
                compareBatch
                  ? batchLabel(compareBatch, sortedBatches, prefix)
                  : null
              }
            />
          );
        })}

        <p
          data-testid='report-disclaimer'
          className='text-muted-foreground text-xs leading-relaxed'
        >
          {t('report.disclaimer')}
        </p>
      </div>

      <aside className='flex flex-col gap-4'>
        <ReportTrail study={study} stats={stats} today={today} />

        {isGuest && (
          <ReportSaveCard
            studyId={studyId}
            nextBatch={nextBatch}
            deadline={deadline}
          />
        )}

        <CollectiveGoal study={study.study} isConsented={isConsented} />
      </aside>
    </div>
  );
}

/**
 * Research participation report for one study.
 *
 * Renders a wide shell with the completion hero, jump chips, one result card
 * per questionnaire, the disclaimer footnote and a passive FAB pass-through.
 * The side column carries the batch trail, the guest save card with its
 * countdown, and the collective goal line.
 *
 * All data loading and aggregation lives in useReportData.
 */
export default function ReportView() {
  const t = useTranslations('common');
  const { state: authState } = useAuth();
  const isGuest = !authState.isAuthenticated;
  const { data: progress } = useResearchProgress();
  const data = useReportData();
  const {
    studyId,
    study,
    responses,
    today,
    loading,
    sortedBatches,
    studyResponses
  } = data;
  const batchCount = sortedBatches.length;
  const studyTitle = study?.study.title;
  const nextBatch = getNextBatch(sortedBatches, today);

  // The guest claim window ends when the anonymous session token expires,
  // falling back to the earliest guest response plus 24 hours.
  const deadline = useMemo(
    () =>
      isGuest
        ? guestClaimDeadline({
            expiresAt: readAnonymousSessionExpiry(),
            authored: studyResponses.map(response => response.authored)
          })
        : null,
    [isGuest, studyResponses]
  );

  if (loading) {
    return (
      <PageLayout variant='wide'>
        <ReportAppBar
          studyId={studyId}
          studyTitle={studyTitle}
          batchCount={batchCount}
        />
        <ContentWraper className='pt-4'>
          <div className='px-4 pb-28 md:pb-8'>
            <ReportSkeleton />
          </div>
        </ContentWraper>
      </PageLayout>
    );
  }

  if (!studyId || !study) {
    return (
      <PageLayout variant='wide'>
        <ReportAppBar
          studyId={studyId}
          studyTitle={studyTitle}
          batchCount={batchCount}
        />
        <ContentWraper className='pt-4'>
          <div className='px-4 pb-28 md:pb-8'>
            <ReportEmptyState
              testId='report-empty-not-found'
              icon={
                <FileQuestion
                  aria-hidden='true'
                  className='text-muted-foreground mb-2 h-8 w-8'
                />
              }
              message={t('report.not_found')}
            />
          </div>
        </ContentWraper>
      </PageLayout>
    );
  }

  if (!responses || studyResponses.length === 0) {
    return (
      <PageLayout variant='wide'>
        <ReportAppBar
          studyId={studyId}
          studyTitle={studyTitle}
          batchCount={batchCount}
        />
        <ContentWraper className='pt-4'>
          <div className='px-4 pb-28 md:pb-8'>
            <ReportEmptyState
              testId='report-empty-no-assessments'
              icon={
                <ClipboardList
                  aria-hidden='true'
                  className='text-muted-foreground mb-2 h-8 w-8'
                />
              }
              message={t('report.no_assessments')}
            />
          </div>
        </ContentWraper>
      </PageLayout>
    );
  }

  const isConsented = studyId
    ? (progress?.consentedStudyIds ?? []).includes(studyId)
    : false;

  return (
    <PageLayout variant='wide'>
      <ReportAppBar
        studyId={studyId}
        studyTitle={studyTitle}
        batchCount={batchCount}
      />
      <ContentWraper className='pt-4'>
        <div className='px-4 pb-28 md:pb-8'>
          <ReportGrid
            data={data}
            isGuest={isGuest}
            isConsented={isConsented}
            deadline={deadline}
          />
        </div>
      </ContentWraper>

      <GuestExitGuard
        studyId={studyId}
        nextBatch={nextBatch}
        deadline={deadline}
        enabled={isGuest}
      />

      <ReportFab
        study={study}
        studyId={studyId}
        today={today}
        isGuest={isGuest}
        hasResponses={responses.length > 0}
        isPatient={Boolean(authState.userInfo?.fhirId)}
        fhirId={authState.userInfo?.fhirId}
        claimDeadline={deadline}
      />
    </PageLayout>
  );
}
