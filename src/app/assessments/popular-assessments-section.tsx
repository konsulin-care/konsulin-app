'use client';

import CardLoader from '@/components/general/card-loader';
import { Badge } from '@/components/ui/badge';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { useTranslations } from '@/i18n';
import { BundleEntry, Questionnaire } from 'fhir/r4';
import { AwardIcon, BookmarkIcon } from 'lucide-react';
import Image from 'next/image';

interface PopularAssessmentsSectionProps {
  popularAssessments: BundleEntry<Questionnaire>[];
  popularLoading: boolean;
  isAuthLoading: boolean;
  onAssessmentClick: (assessment: Questionnaire) => void;
}

/**
 * Static award and label badges rendered on each popular assessment card.
 */
function AssessmentBadges() {
  const t = useTranslations('assessment');
  return (
    <div className='flex min-w-[192px] justify-end gap-2'>
      <Badge className='bg-primary text-primary-foreground flex items-center rounded-[8px] px-[10px] py-[4px]'>
        <AwardIcon size={16} color='white' fill='white' />
        <div className='text-primary-foreground text-xs'>
          {t('best_impact')}
        </div>
      </Badge>
      <Badge className='bg-primary text-primary-foreground rounded-[8px] px-[10px] py-[4px]'>
        <BookmarkIcon size={16} color='white' fill='white' />
      </Badge>
    </div>
  );
}

/**
 * PopularAssessmentCard renders one clickable assessment card: an icon, static
 * badges, and the questionnaire title/description. Clicking invokes onClick.
 */
function PopularAssessmentCard({
  assessment,
  onClick
}: Readonly<{
  assessment: BundleEntry<Questionnaire>;
  onClick: (assessment: Questionnaire) => void;
}>) {
  const t = useTranslations('assessment');
  return (
    <button
      key={assessment.resource.id}
      type='button'
      className='card bg-card flex cursor-pointer flex-col gap-4 text-left'
      onClick={() => {
        onClick(assessment.resource);
      }}
    >
      <div className='flex items-start justify-between'>
        <Image
          src='/images/exercise.svg'
          height={40}
          width={40}
          alt={t('image_exercise_alt')}
        />
        <AssessmentBadges />
      </div>
      <div className='flex flex-col items-start'>
        <span className='text-[12px] font-bold'>
          {assessment.resource.title}
        </span>
        <span className='text-muted-foreground mt-2 max-w-[250px] truncate overflow-hidden text-xs text-ellipsis'>
          {assessment.resource.description}
        </span>
      </div>
    </button>
  );
}

/** Horizontal scrollable list of popular assessment cards. */
export default function PopularAssessmentsSection({
  popularAssessments,
  popularLoading,
  isAuthLoading,
  onAssessmentClick
}: Readonly<PopularAssessmentsSectionProps>) {
  const t = useTranslations('assessment');
  return (
    <div className='bg-muted p-4'>
      <div className='text-muted-foreground mb-2 text-[14px] font-bold'>
        {t('popular_assessment')}
      </div>

      <ScrollArea className='w-full whitespace-nowrap'>
        {popularLoading || isAuthLoading ? (
          <CardLoader item={2} />
        ) : (
          <div className='flex w-max space-x-4 pb-4'>
            {popularAssessments.map(
              (assessment: BundleEntry<Questionnaire>) => (
                <PopularAssessmentCard
                  key={assessment.resource.id}
                  assessment={assessment}
                  onClick={onAssessmentClick}
                />
              )
            )}
          </div>
        )}
        <ScrollBar orientation='horizontal' />
      </ScrollArea>
    </div>
  );
}
