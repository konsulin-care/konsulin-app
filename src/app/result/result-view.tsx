'use client';

import { AppBar, PageHeading, useNavTitle } from '@/components/app-bar';
import ClaimReportFab from '@/components/assessment/claim-report-fab';
import ScoreDisplay from '@/components/assessment/score-display';
import ContentWraper from '@/components/general/content-wraper';
import { useAuth } from '@/context/auth/authContext';
import { useTranslations } from '@/i18n';
import { STORES, dbGetAll } from '@/lib/indexeddb';
import { useQuestionnaireTitle } from '@/services/api/questionnaire-info';
import { questionnaireIdOf } from '@/utils/fhir/questionnaire-url';
import type { QuestionnaireResponse } from 'fhir/r4';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

/** Load QR data from IndexedDB drafts by matching response.id. */
async function loadDraftByQrId(
  qrId: string
): Promise<QuestionnaireResponse | null> {
  const drafts = await dbGetAll<{
    ownerId: string;
    questionnaireId: string;
    response: QuestionnaireResponse;
    updatedAt: number;
  }>(STORES.assessmentDrafts);

  const match = drafts.find(d => d.response?.id === qrId);
  return match?.response ?? null;
}

/**
 * Guest-facing assessment result page.
 *
 * Reads a QuestionnaireResponse ID from ?id=, looks up the data in
 * IndexedDB (saved locally after guest submission), and renders
 * the score display with a shared "Claim Report" CTA for unauthenticated users.
 */
export default function ResultView() {
  const t = useTranslations('common');
  const headerT = useTranslations('page-header');
  const assessmentsLabel = useNavTitle('/assessments', 'assessment_center');
  const searchParams = useSearchParams();
  const { state: authState, isLoading: authLoading } = useAuth();
  const qrId = searchParams.get('id');

  const [qrData, setQrData] = useState<QuestionnaireResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!qrId) {
      setLoading(false);
      return;
    }

    /** Loads the draft questionnaire response for the given QR id. */
    const loadData = async () => {
      try {
        const data = await loadDraftByQrId(qrId);
        setQrData(data);
      } catch {
        // noop
      } finally {
        setLoading(false);
      }
    };
    loadData().catch(() => {
      setLoading(false);
    });
  }, [qrId]);

  // Offer the claim CTA only to guests with a loaded response.
  const showClaim =
    !authLoading && !loading && !authState.isAuthenticated && qrData !== null;

  // Resolve the questionnaire title via the shared cache contract.
  const questionnaireId = questionnaireIdOf(qrData?.questionnaire);
  const { data: questionnaireTitle } = useQuestionnaireTitle(questionnaireId);

  // Still loading auth or data — render nothing
  if (authLoading || loading) {
    return null;
  }

  const parents = [{ label: assessmentsLabel, href: '/assessments' }];

  // No QR found — empty state
  if (!qrId || !qrData) {
    return (
      <>
        <AppBar subtitle={questionnaireTitle} parents={parents} />
        <ContentWraper className='flex grow flex-col p-4'>
          <PageHeading>{headerT('title_assessment_result')}</PageHeading>
          <div className='flex min-h-[300px] items-center justify-center'>
            <p className='text-muted-foreground text-sm'>
              {t('result_not_found')}
            </p>
          </div>
        </ContentWraper>
      </>
    );
  }

  return (
    <>
      <AppBar subtitle={questionnaireTitle} parents={parents} />
      <ContentWraper className='flex grow flex-col p-4'>
        <PageHeading>{headerT('title_assessment_result')}</PageHeading>
        <ScoreDisplay
          questionnaireResponse={qrData}
          isLoading={false}
          resultBrief={null}
          questionnaireTitle={questionnaireTitle}
        />
      </ContentWraper>
      <ClaimReportFab path='/record' qrId={qrId} visible={showClaim} />
    </>
  );
}
