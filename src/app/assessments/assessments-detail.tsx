/* eslint-disable complexity */
'use client';

import { AppBar, PageHeading, useNavTitle } from '@/components/app-bar';
import ContentWraper from '@/components/general/content-wraper';
import EmptyState from '@/components/general/empty-state';
import { LoadingSpinnerIcon } from '@/components/icons';
import PageLayout from '@/components/page-layout';
import { Roles } from '@/constants/roles';
import { useAuth } from '@/context/auth/authContext';
import { useTodaySessions } from '@/hooks/useTodaySessions';
import { useTranslations } from '@/i18n';
import { lazyComponent } from '@/lib/lazy-component';
import { useQuestionnaire } from '@/services/api/assessment';
import { questionnaireIdLabel } from '@/utils/fhir/questionnaire-url';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import AssessmentAboutPanel from './assessment-about-panel';
import Participant from './soap/participant';

const FhirFormsRenderer = lazyComponent(
  () => import('@/components/general/fhir-forms-renderer'),
  { ssr: false }
);

/**
 * Resolve the assessment detail page title: the Questionnaire.title verbatim,
 * or the all-caps questionnaire id when the title is unavailable.
 *
 * @param questionnaire - Questionnaires fetched for the id, or null.
 * @param id - The questionnaire id from the URL.
 * @returns The title to display in the page header.
 */
export function resolveDetailPageTitle(
  questionnaire: Array<{ resource?: { title?: string } }> | null,
  id: string
): string {
  return questionnaire?.[0]?.resource?.title ?? questionnaireIdLabel(id);
}

/**
 * Read the number of questions from the loaded questionnaire payload.
 *
 * @param data - Questionnaire bundle entries or a bare resource.
 * @returns Question count, or undefined when unavailable.
 */
function readQuestionCount(data: unknown): number | undefined {
  if (Array.isArray(data)) {
    const first = data[0] as
      { resource?: { item?: readonly unknown[] } } | undefined;
    return first?.resource?.item?.length;
  }
  if (data && typeof data === 'object' && 'item' in data) {
    const items = (data as { item?: unknown }).item;
    return Array.isArray(items) ? items.length : undefined;
  }
  return undefined;
}

/** Assessment detail page: loads and renders a FHIR Questionnaire via AEHRC forms. */
export default function AssessmentsDetail() {
  const t = useTranslations('assessment');
  const tHeader = useTranslations('page-header');
  const assessmentsLabel = useNavTitle('/assessments', 'assessment_center');
  const searchParams = useSearchParams();
  const id = searchParams.get('id') ?? '';
  const { state: authState, isLoading: isAuthLoading } = useAuth();
  const { data: questionnaire, isLoading: questionnaireIsLoading } =
    useQuestionnaire(id);
  const [participantId, setParticipantId] = useState('');
  const [patientsListToday, setPatientListToday] = useState([]); // NOSONAR: already destructured value+setter pair; over-eager finding

  const { data: todaySessions, isLoading: isPatientListLoading } =
    useTodaySessions();

  const role = authState.userInfo.role_name;
  const isPractitioner = role === Roles.Practitioner;
  const practitionerId = isPractitioner ? authState.userInfo.fhirId : null;
  /** Only patients and guests assess themselves; every other role fills the
   * form for a patient picked from the participant selector. */
  const isSelfPatient = role === Roles.Patient || role === Roles.Guest;

  useEffect(() => {
    globalThis.window.scrollTo(0, 0);
  }, [id]);

  useEffect(() => {
    if (todaySessions.length === 0) return;

    setPatientListToday(todaySessions);
  }, [todaySessions]);

  const isLoading =
    questionnaireIsLoading || isAuthLoading || isPatientListLoading;
  const title = isLoading ? '' : resolveDetailPageTitle(questionnaire, id);
  const questionnaireResource = questionnaire?.[0]?.resource;
  const hasQuestionnaire = Array.isArray(questionnaire)
    ? questionnaire.length > 0
    : Boolean(questionnaire);
  const subtitle = hasQuestionnaire
    ? tHeader('subtitle_questions', {
        count: readQuestionCount(questionnaire) ?? 0
      })
    : undefined;
  const parents = [{ label: assessmentsLabel, href: '/assessments' }];

  /** Renders loading state, empty state, or the Questionnaire form with participant selector. */
  const renderContent = () => {
    if (isLoading) {
      return (
        <div className='flex min-h-screen min-w-full items-center justify-center'>
          <LoadingSpinnerIcon
            width={56}
            height={56}
            className='w-full animate-spin'
          />
        </div>
      );
    }
    if (!questionnaire || questionnaire.length === 0) {
      return (
        <EmptyState
          className='py-16'
          title={t('not_found')}
          subtitle={t('empty_subtitle')}
        />
      );
    }
    return (
      <div className='flex flex-col gap-5'>
        {!isSelfPatient && (
          <Participant
            list={patientsListToday}
            value={participantId}
            placeholder={t('select_patient')}
            onSelect={value => setParticipantId(value.patientId)}
          />
        )}
        <FhirFormsRenderer
          key={id}
          questionnaire={questionnaire?.[0]?.resource}
          isAuthenticated={authState.isAuthenticated}
          patientId={
            isSelfPatient ? (authState.userInfo.fhirId ?? '') : participantId
          }
          formType={
            questionnaire?.[0]?.resource?.useContext?.[0]?.valueCodeableConcept
              ?.coding?.[0]?.code
          }
          role={role}
          practitionerId={practitionerId}
        />
      </div>
    );
  };

  return (
    <PageLayout variant='wide'>
      <AppBar subtitle={subtitle} parents={parents} />
      <ContentWraper className='pt-4'>
        <PageHeading className='px-4 pt-4'>{title}</PageHeading>
        <div className='grid gap-6 p-4 lg:grid-cols-3'>
          <div
            data-testid='assessment-form-column'
            className={
              isLoading ? 'min-h-screen lg:col-span-2' : 'lg:col-span-2'
            }
          >
            {renderContent()}
          </div>
          {questionnaireResource ? (
            <AssessmentAboutPanel
              questionnaire={questionnaireResource}
              isGuest={role === Roles.Guest}
            />
          ) : null}
        </div>
      </ContentWraper>
    </PageLayout>
  );
}
