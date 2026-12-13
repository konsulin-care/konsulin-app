import { useTranslations } from '@/i18n';
import {
  CalendarClock,
  CalendarRange,
  Check,
  Clock,
  Users,
  type LucideIcon
} from 'lucide-react';
import type { GetBackItem, StudyKind } from './study-facts';
import StudyQuestions from './study-questions';

export type OverviewStatus = 'open' | 'needs_you' | 'shared' | 'closed';

export interface OverviewQuestionnaire {
  id: string;
  title: string;
  minutes?: number;
  done?: boolean;
  shared?: boolean;
}

export interface StudyOverviewProps {
  title?: string;
  headingLevel?: 'h1' | 'h2' | 'h3';
  group?: string;
  lead?: string;
  status?: OverviewStatus;
  question?: string;
  extraQuestions?: string[];
  description?: string;
  minutes?: number;
  kind?: StudyKind;
  openUntil?: string;
  whoCanJoin?: string;
  questionnaires?: OverviewQuestionnaire[];
  getBack?: GetBackItem[];
  joined?: boolean;
  batchLabel?: string;
}

type Translate = (
  key: string,
  values?: Record<string, string | number>
) => string;

interface Fact {
  key: string;
  label: string;
  value: string | undefined;
  icon: LucideIcon;
}

/**
 * Builds the kind fact text.
 * @param kind - study kind, if known
 * @param t - translator
 * @returns text or undefined
 */
function describeKind(
  kind: StudyKind | undefined,
  t: Translate
): string | undefined {
  if (!kind) return undefined;
  if (kind.kind === 'one-time') return t('overview.kind_one_time');
  return t('overview.kind_batch', { index: kind.index, total: kind.total });
}

const EMPTY_QUESTIONNAIRES: OverviewQuestionnaire[] = [];
const EMPTY_GET_BACK: GetBackItem[] = [];
const EMPTY_QUESTIONS: string[] = [];

/**
 * Shared presentational block for a study (study page and form preview).
 * @param props - study fields; any missing field is omitted
 * @returns the overview section
 */
export default function StudyOverview(props: Readonly<StudyOverviewProps>) {
  const t = useTranslations('research');
  const Heading = props.headingLevel ?? 'h2';
  const items = props.questionnaires ?? EMPTY_QUESTIONNAIRES;
  const getBack = props.getBack ?? EMPTY_GET_BACK;
  const extraQuestions = props.extraQuestions ?? EMPTY_QUESTIONS;
  const questions = [props.question, ...extraQuestions].filter(
    (question): question is string =>
      question !== undefined && question.trim().length > 0
  );
  const kicker =
    props.group && props.lead
      ? t('overview.kicker', { group: props.group, name: props.lead })
      : props.group;
  const facts: Fact[] = [
    {
      key: 'time',
      label: t('overview.fact_time'),
      value:
        props.minutes === undefined
          ? undefined
          : t('overview.time_value', { minutes: props.minutes }),
      icon: Clock
    },
    {
      key: 'kind',
      label: t('overview.fact_kind'),
      value: describeKind(props.kind, t),
      icon: CalendarRange
    },
    {
      key: 'open_until',
      label: t('overview.fact_open_until'),
      value: props.openUntil,
      icon: CalendarClock
    },
    {
      key: 'who',
      label: t('overview.fact_who'),
      value: props.whoCanJoin,
      icon: Users
    }
  ];
  const answerHeading = props.batchLabel
    ? t('overview.answer_heading_batch', { batch: props.batchLabel })
    : t('overview.answer_heading');
  return (
    <section className='flex flex-col gap-4'>
      {kicker ? (
        <p className='text-muted-foreground text-sm'>{kicker}</p>
      ) : null}
      {props.status ? (
        <span className='border-border inline-flex w-fit rounded-lg border px-2 py-1 text-sm'>
          {t(`overview.status_${props.status}`)}
        </span>
      ) : null}
      {props.title ? (
        <Heading className='text-2xl font-extrabold tracking-tight md:text-3xl'>
          {props.title}
        </Heading>
      ) : null}
      <StudyQuestions questions={questions} />
      {props.description ? (
        <p className='text-sm'>{props.description}</p>
      ) : null}
      <dl className='flex flex-wrap gap-x-6 gap-y-3 text-sm'>
        {facts.map(fact =>
          fact.value ? (
            <div key={fact.key} className='flex items-start gap-2'>
              <fact.icon
                className='text-muted-foreground mt-0.5 h-4 w-4 shrink-0'
                aria-hidden='true'
              />
              <div>
                <dt className='text-muted-foreground text-xs'>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            </div>
          ) : null
        )}
      </dl>
      {items.length > 0 ? (
        <div>
          <h3 className='text-sm font-semibold'>{answerHeading}</h3>
          <ol className='border-border divide-border mt-2 divide-y border-t text-sm'>
            {items.map((q, index) => (
              <li key={q.id} className='flex items-start gap-3 py-3'>
                <span className='bg-muted flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold'>
                  {index + 1}
                </span>
                <div className='flex flex-1 flex-col gap-1'>
                  <span className='font-medium'>{q.title}</span>
                  {q.minutes === undefined ? null : (
                    <span className='text-muted-foreground text-xs'>
                      {t('overview.item_minutes', { minutes: q.minutes })}
                    </span>
                  )}
                  {q.shared ? (
                    <span className='text-muted-foreground text-xs'>
                      {t('overview.shared')}
                    </span>
                  ) : null}
                </div>
                {props.joined && q.done ? (
                  <span className='mt-0.5 inline-flex items-center'>
                    <Check className='h-4 w-4' aria-hidden='true' />
                    <span className='sr-only'>{t('overview.done_mark')}</span>
                  </span>
                ) : null}
              </li>
            ))}
          </ol>
        </div>
      ) : null}
      {getBack.length > 0 ? (
        <div>
          <h3 className='text-sm font-semibold'>
            {t('overview.get_back_heading')}
          </h3>
          <ul className='mt-2 flex flex-col gap-2 text-sm'>
            {getBack.map(key => (
              <li key={key} className='flex items-start gap-2'>
                <Check
                  className='text-muted-foreground mt-0.5 h-4 w-4 shrink-0'
                  aria-hidden='true'
                />
                <span>{t(`overview.get_back_${key}`)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
