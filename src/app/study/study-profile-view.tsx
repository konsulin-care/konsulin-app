import type { ReactNode } from 'react';

import { useTranslations } from '@/i18n';
import type { GetBackItem, StudyKind } from './study-facts';
import StudyOverview, { type OverviewQuestionnaire } from './study-overview';
import { StudyRunBy, type EthicsCode } from './study-run-by';
import { StudySchedule, type ScheduleBatch } from './study-schedule';

/** Everything the shared study view renders for one study. */
export interface StudyProfileViewModel {
  title?: string;
  question?: string;
  /** Research questions after the first one. */
  extraQuestions?: string[];
  description?: string;
  group?: string;
  lead?: string;
  minutes?: number;
  kind?: StudyKind;
  /** 1-based position of the batch a participant answers now. */
  answerBatch?: { index: number; total: number };
  whoCanJoin?: string;
  batches: ScheduleBatch[];
  questionnaires: OverviewQuestionnaire[];
  getBack: GetBackItem[];
  collaborators: string[];
  /** Collaborating organizations, rendered before the collaborating people. */
  organizationCollaborators?: string[];
  ethics: EthicsCode | 'not-stated';
  ethicsReference?: string;
  contactEmail?: string;
}

export interface StudyProfileViewProps {
  profile: StudyProfileViewModel;
  mode: 'participant' | 'preview';
  headingLevel?: 'h1' | 'h2' | 'h3';
  joined?: boolean;
  goal?: ReactNode;
  aside?: ReactNode;
}

type Translate = (
  key: string,
  values?: Record<string, string | number>
) => string;

/**
 * Resolves a participant or preview title or question.
 * @param value - typed value, possibly empty
 * @param placeholderKey - message key used when the value is empty
 * @param mode - participant or preview rendering
 * @param t - research translator
 * @returns the value, or the placeholder in preview mode
 */
function fieldText(
  value: string | undefined,
  placeholderKey: string,
  mode: 'participant' | 'preview',
  t: Translate
): string | undefined {
  if (value?.trim()) return value;
  if (mode === 'preview') return t(placeholderKey);
  return undefined;
}

/**
 * Kind text used by the preview, where several batches are summarised.
 * @param profile - study profile being previewed
 * @param t - research translator
 * @returns the preview kind text, or undefined without a known kind
 */
function previewKindText(
  profile: StudyProfileViewModel,
  t: Translate
): string | undefined {
  if (profile.batches.length > 1) {
    return t('overview.kind_repeated', { count: profile.batches.length });
  }
  if (profile.kind?.kind === 'one-time') return t('overview.kind_one_time');
  return undefined;
}

/**
 * Shared study page for participants and for the researcher review preview.
 * @param props - study profile, rendering mode and optional side slots
 * @returns the two-column study layout
 */
export default function StudyProfileView(
  props: Readonly<StudyProfileViewProps>
) {
  const t = useTranslations('research');
  const { profile, mode } = props;
  const isPreview = mode === 'preview';
  const kindFact = isPreview ? previewKindText(profile, t) : undefined;
  const batchLabel = profile.answerBatch
    ? t('overview.kind_batch', {
        index: profile.answerBatch.index,
        total: profile.answerBatch.total
      })
    : undefined;
  return (
    <div className='@container'>
      <div className='grid gap-6 @3xl:grid-cols-3'>
        <div className='order-1 flex flex-col gap-6 @3xl:col-span-2'>
          <StudyOverview
            headingLevel={isPreview ? 'h3' : 'h1'}
            title={fieldText(
              profile.title,
              'preview.title_placeholder',
              mode,
              t
            )}
            question={fieldText(
              profile.question,
              'preview.question_placeholder',
              mode,
              t
            )}
            extraQuestions={profile.extraQuestions}
            description={profile.description}
            group={profile.group}
            lead={profile.lead}
            minutes={profile.minutes}
            kind={isPreview ? undefined : profile.kind}
            whoCanJoin={profile.whoCanJoin}
            questionnaires={profile.questionnaires}
            getBack={profile.getBack}
            joined={props.joined}
            batchLabel={batchLabel}
          />
          {kindFact ? (
            <dl className='flex flex-col gap-2 text-sm'>
              <div>
                <dt className='text-muted-foreground'>
                  {t('overview.fact_kind')}
                </dt>
                <dd>{kindFact}</dd>
              </div>
            </dl>
          ) : null}
          <StudySchedule batches={profile.batches} />
        </div>
        <aside className='order-2 flex flex-col gap-4 @3xl:col-start-3 @3xl:row-start-1'>
          <StudyRunBy
            group={profile.group}
            lead={profile.lead}
            collaborators={profile.collaborators}
            organizationCollaborators={profile.organizationCollaborators}
            ethics={profile.ethics}
            ethicsReference={profile.ethicsReference}
            contactEmail={profile.contactEmail}
            goal={props.goal}
          />
          {props.aside}
        </aside>
      </div>
    </div>
  );
}
