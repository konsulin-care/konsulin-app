'use client';

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger
} from '@/components/ui/collapsible';
import { useTranslations } from '@/i18n';
import { ChevronDown } from 'lucide-react';
import { useState } from 'react';

export interface StudyQuestionsProps {
  questions: string[];
}

const VISIBLE_COUNT = 2;

/**
 * Renders a numbered list of research questions.
 * @param props - questions to list and the number of the first item
 * @returns the list
 */
function QuestionList(
  props: Readonly<{
    questions: string[];
    start?: number;
  }>
) {
  return (
    <ol
      className='flex list-decimal flex-col gap-1 ps-6 text-lg font-semibold'
      start={props.start}
    >
      {props.questions.map(question => (
        <li key={`${props.start ?? 1}-${question}`}>{question}</li>
      ))}
    </ol>
  );
}

/**
 * Renders the study's research questions: plain subtitle for one, a labelled
 * list for two or three, and a collapsible list for four or more.
 * @param props - the questions, empty entries already removed
 * @returns the questions block, or null when there are none
 */
export default function StudyQuestions(props: Readonly<StudyQuestionsProps>) {
  const t = useTranslations('research');
  const [open, setOpen] = useState(false);
  const questions = props.questions;
  if (questions.length === 0) return null;
  if (questions.length === 1) {
    return <p className='text-lg font-semibold'>{questions[0]}</p>;
  }
  if (questions.length <= 3) {
    return (
      <div className='flex flex-col gap-1'>
        <p className='text-muted-foreground text-xs font-semibold tracking-wide uppercase'>
          {t('overview.questions_label')}
        </p>
        <QuestionList questions={questions} />
      </div>
    );
  }
  const visible = questions.slice(0, VISIBLE_COUNT);
  const hidden = questions.slice(VISIBLE_COUNT);
  return (
    <div className='flex flex-col gap-1'>
      <QuestionList questions={visible} />
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger className='text-muted-foreground hover:text-foreground inline-flex w-fit items-center gap-1 text-sm font-medium transition-colors motion-reduce:transition-none'>
          {open
            ? t('overview.questions_less')
            : t('overview.questions_more', { count: hidden.length })}
          <ChevronDown
            className='h-4 w-4 transition-transform duration-200 data-[state=open]:rotate-180 motion-reduce:transition-none'
            data-state={open ? 'open' : 'closed'}
            aria-hidden='true'
          />
        </CollapsibleTrigger>
        <CollapsibleContent className='data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down overflow-hidden motion-reduce:animate-none'>
          <QuestionList questions={hidden} start={VISIBLE_COUNT + 1} />
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
