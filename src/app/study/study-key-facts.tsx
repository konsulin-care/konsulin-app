import { useTranslations } from '@/i18n';
import {
  CalendarClock,
  CalendarRange,
  Clock,
  FileText,
  Users,
  type LucideIcon
} from 'lucide-react';
import type { StudyKind } from './study-facts';

export interface StudyKeyFactsProps {
  minutes?: number;
  questionnaireCount?: number;
  kind?: StudyKind;
  batchLabel?: string;
  openUntil?: string;
  whoCanJoin?: string;
}

type Translate = (
  key: string,
  values?: Record<string, string | number>
) => string;

interface Fact {
  key: string;
  label?: string;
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

/**
 * Renders the study key facts as rounded chips with tinted icon tiles.
 * A chip is omitted when its value is unknown.
 * @param props - study facts to show
 * @returns the fact chip list, or null when there are no facts
 */
export default function StudyKeyFacts(props: Readonly<StudyKeyFactsProps>) {
  const t = useTranslations('research');
  const kindText = props.batchLabel ?? describeKind(props.kind, t);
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
      key: 'questionnaires',
      value:
        props.questionnaireCount !== undefined && props.questionnaireCount > 0
          ? t('overview.fact_questionnaires', {
              count: props.questionnaireCount
            })
          : undefined,
      icon: FileText
    },
    {
      key: 'kind',
      label: t('overview.fact_kind'),
      value: kindText,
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
  const visible = facts.filter(
    (fact): fact is Fact & { value: string } =>
      fact.value !== undefined && fact.value.trim().length > 0
  );
  if (visible.length === 0) return null;
  return (
    <ul className='flex flex-wrap gap-2 text-sm'>
      {visible.map((fact, index) => (
        <li
          key={fact.key}
          style={{ animationDelay: `${index * 40}ms` }}
          className='bg-card border-border animate-in fade-in slide-in-from-bottom-2 flex items-center gap-2 rounded-full border py-1 ps-1 pe-3 duration-300 motion-reduce:animate-none'
        >
          <span className='bg-accent text-accent-foreground flex h-7 w-7 shrink-0 items-center justify-center rounded-full'>
            <fact.icon className='h-4 w-4' aria-hidden='true' />
          </span>
          <span className='flex flex-col leading-tight'>
            {fact.label ? (
              <span className='text-muted-foreground text-xs'>
                {fact.label}
              </span>
            ) : null}
            <span>{fact.value}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
