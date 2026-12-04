/* eslint-disable complexity */
/* reason: assessment drawer renders practitioner/patient views with rich sub-sections */
'use client';

import AppDrawer from '@/components/ui/app-drawer';
import { Badge } from '@/components/ui/badge';
import { DrawerDescription } from '@/components/ui/drawer';
import { useTranslations } from '@/i18n';
import type { ResearchProgress } from '@/utils/fhir/research';
import { customMarkdownComponents } from '@/utils/helper';
import { Questionnaire, ResearchStudy } from 'fhir/r4';
import ReactMarkdown from 'react-markdown';
import QRCode from 'react-qr-code';

interface AssessmentDrawerContentProps {
  /** Whether the drawer is open. */
  open: boolean;
  selectedAssessment: Questionnaire | ResearchStudy | null;
  researchUrl: string;
  /** True when the study's current batch is fully completed. */
  researchComplete: boolean;
  currentLocation: string;
  isPending: boolean;
  isPractitioner: boolean;
  onClose: () => void;
  startTransition: React.TransitionStartFunction;
  router: { push: (url: string, options?: Record<string, unknown>) => void };
}

/**
 * Derives the research navigation state for a selected ResearchStudy:
 * the first uncompleted questionnaire of the current batch, or a completion
 * flag when the batch is fully done.
 *
 * @param selectedAssessment - The drawer's selected resource.
 * @param progress - Shared research progress, may be undefined while loading.
 * @returns The researchUrl to deep-link to and whether the study is complete.
 */
export function deriveResearchNavigation(
  selectedAssessment: Questionnaire | ResearchStudy | null,
  progress: ResearchProgress | undefined
): { researchUrl: string; researchComplete: boolean } {
  if (selectedAssessment?.resourceType !== 'ResearchStudy') {
    return { researchUrl: '', researchComplete: false };
  }
  const study = progress?.studies.find(
    item => item.study.id === selectedAssessment.id
  );
  const hasCurrentBatch = Boolean(study?.currentBatch);
  const researchUrl = study?.firstUncompletedQuestionnaireId ?? '';
  return {
    researchUrl,
    researchComplete: hasCurrentBatch && !researchUrl
  };
}

/** Description card with brief text rendered as markdown. */
function DescriptionCard({
  text,
  t
}: Readonly<{ text: string; t: (key: string) => string }>) {
  return (
    <div className='card bg-muted mt-4 border-0'>
      <div className='font-bold'>{t('brief')}</div>
      <hr className='border-border my-4' />
      <div className='flex flex-wrap gap-[10px] text-sm'>
        <DrawerDescription>
          <ReactMarkdown components={customMarkdownComponents}>
            {text}
          </ReactMarkdown>
        </DrawerDescription>
      </div>
    </div>
  );
}

/** Assessment detail drawer with QR code, description, and action button. */
export default function AssessmentDrawerContent({
  open,
  selectedAssessment,
  researchUrl,
  researchComplete,
  currentLocation,
  isPending,
  isPractitioner,
  onClose,
  startTransition,
  router
}: Readonly<AssessmentDrawerContentProps>) {
  const t = useTranslations('assessment');
  const showBadge =
    selectedAssessment?.resourceType === 'ResearchStudy' &&
    (selectedAssessment.note?.length ?? 0) > 0;

  /** Navigate to the assessment detail, the next batch questionnaire, or the research page. */
  const handleButtonClick = () => {
    if (selectedAssessment?.resourceType === 'ResearchStudy') {
      if (researchComplete) {
        startTransition(() => {
          router.push('/research');
        });
        return;
      }
      if (!researchUrl) return;
      startTransition(() => {
        router.push(`/assessments?id=${researchUrl}`);
      });
      return;
    }
    if (selectedAssessment?.id) {
      startTransition(() => {
        router.push(`/assessments?id=${selectedAssessment.id}`);
      });
    }
  };

  const isButtonDisabled =
    isPending ||
    (selectedAssessment?.resourceType === 'ResearchStudy' &&
      !researchUrl &&
      !researchComplete);

  const buttonText = (() => {
    if (isPractitioner) return t('fill_assessment_patient');
    if (selectedAssessment?.resourceType === 'ResearchStudy') {
      return researchComplete ? t('view_research') : t('start');
    }
    return t('start_test');
  })();

  const renderBadge = showBadge && (
    <Badge
      style={{ justifySelf: 'center' }}
      className='bg-accent text-accent-foreground ring-turquoise-deep flex w-fit rounded-[8px] px-[10px] py-[4px] ring-1'
    >
      <div className='text-accent-foreground text-xs'>
        {t('estimated_time', {
          time: selectedAssessment?.note?.[0]?.text ?? ''
        })}
      </div>
    </Badge>
  );

  return (
    <AppDrawer
      open={open}
      onClose={onClose}
      title={
        <>
          {renderBadge}
          <span className='block text-center text-2xl'>
            {selectedAssessment?.title}
          </span>
        </>
      }
      ctaLabel={buttonText}
      onCtaClick={handleButtonClick}
      ctaDisabled={isButtonDisabled}
      ctaLoading={isPending}
    >
      {isPractitioner ? (
        <DrawerDescription>
          <QRCode
            size={150}
            style={{
              height: '290px',
              maxWidth: '100%',
              width: '100%',
              margin: '32px 0'
            }}
            value={currentLocation}
            viewBox='0 0 256 256'
          />
        </DrawerDescription>
      ) : (
        <>
          <DescriptionCard
            text={
              selectedAssessment && 'description' in selectedAssessment
                ? selectedAssessment.description
                : ''
            }
            t={t}
          />

          {selectedAssessment?.resourceType === 'ResearchStudy' && (
            <div>
              <div className='mt-4 font-bold'>{t('researcher')}</div>
              {(selectedAssessment.contact ?? []).map((item, index) => (
                <div
                  className='card bg-muted mt-2 border-0 text-sm'
                  key={item.name ?? `contact-${index}`}
                >
                  {item.name}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </AppDrawer>
  );
}
