'use client';

import { AppBar, PageHeading, useNavTitle } from '@/components/app-bar';
import { PractitionerRoute } from '@/components/auth/practitioner-route';
import ContentWraper from '@/components/general/content-wraper';
import { LoadingSpinnerIcon } from '@/components/icons';
import SoapForm from '@/components/soap-report/soap-form';
import { useAuth } from '@/context/auth/authContext';
import { useTodaySessions } from '@/hooks/useTodaySessions';
import { useTranslations } from '@/i18n';
import { useQuestionnaireSoap } from '@/services/api/assessment';
import { useEffect, useState } from 'react';
import Participant from './participant';

/**
 * Renders the practitioner SOAP report page.
 *
 * @returns The SOAP report page.
 */
export default function Soap() {
  const t = useTranslations('assessment');
  const tHeader = useTranslations('page-header');
  const title = useNavTitle('/assessments/soap', 'title_soap_report');
  const { state: authState } = useAuth();
  const [participantId, setParticipantId] = useState('');
  const [patientsListToday, setPatientListToday] = useState([]);
  const { data: questionnaireData, isLoading: isQuestionnaireLoading } =
    useQuestionnaireSoap();
  const { data: todaySessions, isLoading: isPatientListLoading } =
    useTodaySessions();

  useEffect(() => {
    if (!todaySessions || todaySessions.length === 0) return;

    setPatientListToday(todaySessions);
  }, [todaySessions]);

  return (
    <PractitionerRoute>
      <>
        <AppBar
          subtitle={tHeader('subtitle_sessions_today', {
            count: todaySessions?.length ?? 0
          })}
        />

        <ContentWraper>
          <PageHeading className='px-4 pt-4'>{title}</PageHeading>
          {isQuestionnaireLoading || isPatientListLoading ? (
            <div className='flex min-h-screen min-w-full items-center justify-center'>
              <LoadingSpinnerIcon
                width={56}
                height={56}
                className='w-full animate-spin'
              />
            </div>
          ) : (
            <div className='flex min-h-screen flex-col gap-5 p-4'>
              <Participant
                list={patientsListToday}
                value={participantId}
                placeholder={t('select_patient')}
                onSelect={value => {
                  setParticipantId(value.patientId);
                }}
              />
              <SoapForm
                questionnaire={questionnaireData}
                patientId={participantId}
                practitionerId={authState.userInfo.fhirId}
                mode='create'
              />
            </div>
          )}
        </ContentWraper>
      </>
    </PractitionerRoute>
  );
}
