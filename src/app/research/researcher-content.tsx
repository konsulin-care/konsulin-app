'use client';

import EmptyState from '@/components/general/empty-state';
import { Button } from '@/components/ui/button';
import { useTranslations } from '@/i18n';
import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import type { StudyProgress } from '@/utils/fhir/research';
import { researcherStudyStatus } from '@/utils/fhir/researcher-study-status';
import { localDateOf } from '@/utils/local-date';
import { useState } from 'react';
import ResearchSkeleton from './research-skeleton';
import AtAGlance from './researcher/at-a-glance';
import GetStartedCard from './researcher/get-started-card';
import GivenBackList from './researcher/given-back-list';
import ResearcherIntro, {
  ResearcherSectionHeading
} from './researcher/researcher-intro';
import ResearcherStudyCard from './researcher/researcher-study-card';

export interface ResearcherContentProps {
  /** True while the researcher dashboard query is loading. */
  isLoading: boolean;
  /** Researcher studies with their batches. */
  studies: ResearchStudyWithBatches[];
  /** True when the researcher dashboard query failed. */
  isError?: boolean;
  /** Legacy carousel focus id, kept for the research content facade. */
  activeId?: string;
  /** Legacy carousel slide handler, kept for the research content facade. */
  onSlideChange?: (studyId: string) => void;
  /** Legacy carousel study click handler, kept for the facade. */
  onStudyClick?: (studyId: string) => void;
  /** Legacy practitioner id prop, kept for the research content facade. */
  practitionerId?: string;
  /** Legacy active study id prop, kept for the research content facade. */
  activeStudyId?: string;
}

/** Props of the researcher studies section. */
interface StudiesSectionProps {
  /** Researcher studies to render as cards. */
  studies: ResearchStudyWithBatches[];
}

/** Rank of each study status on the researcher home, lowest first. */
const STATUS_RANK = {
  'finding-due': 0,
  open: 1,
  upcoming: 2,
  finished: 3
} as const;

/** A study entry paired with its computed status rank. */
interface RankedStudy {
  entry: ResearchStudyWithBatches;
  rank: number;
  index: number;
}

/**
 * Ranks each study by status and returns them sorted stably (page order ties).
 *
 * @param studies - Researcher studies with their batches.
 * @param today - Reference date, yyyy-mm-dd.
 * @returns Entries sorted finding-due, open, upcoming, finished.
 */
function rankStudies(
  studies: readonly ResearchStudyWithBatches[],
  today: string
): RankedStudy[] {
  return studies
    .map((entry, index) => ({
      entry,
      index,
      rank: STATUS_RANK[
        researcherStudyStatus(entry.study, entry.batches, today).kind
      ]
    }))
    .toSorted((a, b) => a.rank - b.rank || a.index - b.index);
}

/** Maps researcher study data to the StudyProgress format used by hooks. */
export function mapResearcherStudyToProgress(
  study: ResearchStudyWithBatches | null
): StudyProgress | null {
  if (!study) return null;
  return {
    study: study.study,
    batches: study.batches,
    currentBatch: study.currentBatch,
    completedCount: 0,
    totalCount: study.currentBatch?.questionnaireIds.length ?? 0,
    isComplete: false,
    firstUncompletedQuestionnaireId: null,
    completedQuestionnaireIds: [],
    history: []
  };
}

/**
 * Renders the researcher studies as a card grid, or the empty state when the
 * researcher has no studies yet.
 *
 * @param props - Studies to render.
 * @returns The grid or the empty state element.
 */
function StudiesSection({ studies }: Readonly<StudiesSectionProps>) {
  const t = useTranslations('research');
  const [showFinished, setShowFinished] = useState(false);

  if (studies.length === 0) {
    return (
      <EmptyState
        className='py-8'
        title={t('no_studies_title')}
        subtitle={t('no_studies_subtitle')}
      />
    );
  }

  const today = localDateOf(new Date().toISOString());
  const ranked = rankStudies(studies, today);
  const finishedCount = ranked.filter(item => item.rank === 3).length;
  const visible = showFinished
    ? ranked
    : ranked.filter(item => item.rank !== 3);

  return (
    <div className='flex flex-col gap-4'>
      <ul className='grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-6'>
        {visible.map(({ entry, index }) => (
          <li key={entry.study.id ?? String(index)} className='h-full'>
            <ResearcherStudyCard study={entry} today={today} />
          </li>
        ))}
      </ul>
      {finishedCount > 0 ? (
        <div>
          <Button
            type='button'
            variant='link'
            onClick={() => setShowFinished(current => !current)}
          >
            {showFinished
              ? t('researcher_card.hide_finished')
              : t('researcher_card.show_finished', { count: finishedCount })}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Researcher home: the intro, the get-started or at-a-glance section, study
 * cards and the read-only list of findings the researcher gave back.
 *
 * @param props - Loading flag, studies, error flag and practitioner id.
 * @returns The researcher home element or its loading skeleton.
 */
export default function ResearcherContent({
  isLoading,
  studies,
  isError = false,
  practitionerId
}: Readonly<ResearcherContentProps>) {
  if (isLoading) {
    return <ResearchSkeleton />;
  }

  const studyResources = studies.map(entry => entry.study);
  const hasStudies = studies.length > 0;

  return (
    <div data-testid='researcher-home' className='flex flex-col gap-6'>
      <ResearcherIntro />
      <section
        data-testid='researcher-section-one'
        className='flex flex-col gap-3'
      >
        <ResearcherSectionHeading
          kind={hasStudies ? 'at-a-glance' : 'get-started'}
        />
        {hasStudies ? (
          <AtAGlance studies={studies} practitionerId={practitionerId} />
        ) : (
          <GetStartedCard />
        )}
      </section>
      <section data-testid='researcher-studies' className='flex flex-col gap-3'>
        <ResearcherSectionHeading kind='your-studies' count={studies.length} />
        <StudiesSection studies={studies} />
      </section>
      <section
        data-testid='researcher-given-back'
        className='flex flex-col gap-3'
      >
        <ResearcherSectionHeading kind='given-back' />
        <GivenBackList studies={studyResources} isError={isError} />
      </section>
    </div>
  );
}
