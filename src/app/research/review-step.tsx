'use client';

import { Button } from '@/components/ui/button';
import { useTranslations } from '@/i18n';
import type { ReactNode } from 'react';
import type { FormPage } from './form-pages';

/** Props of the review page of the researcher create/edit study form. */
export interface ReviewStepProps {
  title: string;
  questionnaireCount: number;
  batchCount: number;
  onNavigate: (page: FormPage) => void;
  preview: ReactNode;
}

type Translate = (
  key: string,
  values?: Record<string, string | number>
) => string;

interface ChecklistRowProps {
  page: FormPage;
  label: string;
  value: string;
  t: Translate;
  onNavigate: (page: FormPage) => void;
}

/**
 * One checklist row with its value and an edit link to the matching page.
 * @param props - target page, row label, resolved value, translator and navigator
 * @returns The checklist row
 */
function ChecklistRow({
  page,
  label,
  value,
  t,
  onNavigate
}: Readonly<ChecklistRowProps>) {
  return (
    <li
      data-testid={`review-row-${page}`}
      className='border-border flex items-center justify-between gap-3 border-b py-3 last:border-b-0'
    >
      <div className='flex min-w-0 flex-col gap-0.5'>
        <span className='text-muted-foreground text-xs font-semibold tracking-wide uppercase'>
          {label}
        </span>
        <span className='text-foreground truncate text-sm'>{value}</span>
      </div>
      <Button
        type='button'
        variant='link'
        size='sm'
        aria-label={t('review.edit_aria', { section: label })}
        onClick={() => onNavigate(page)}
      >
        {t('review.edit')}
      </Button>
    </li>
  );
}

/**
 * Batch count copy, singular or plural.
 * @param count - number of batches in the draft
 * @param t - research translator
 * @returns The batch count text
 */
function batchCountText(count: number, t: Translate): string {
  return count === 1
    ? t('review.batches_one', { count })
    : t('review.batches_other', { count });
}

/**
 * Review page: per-step checklist with edit links plus the participant preview.
 * @param props - study title, questionnaire and batch counts, navigator and preview node
 * @returns The review step
 */
export default function ReviewStep({
  title,
  questionnaireCount,
  batchCount,
  onNavigate,
  preview
}: Readonly<ReviewStepProps>) {
  const t = useTranslations('research');
  const titleText = title.trim() ? title : t('review.title_placeholder');
  return (
    <section data-testid='review-step' className='flex flex-col gap-6'>
      <div className='flex flex-col gap-2'>
        <h2 className='text-lg font-semibold'>{t('review.heading')}</h2>
        <ul className='border-border bg-card rounded-lg border px-4'>
          <ChecklistRow
            page='title'
            label={t('review.details')}
            value={titleText}
            t={t}
            onNavigate={onNavigate}
          />
          <ChecklistRow
            page='questionnaire'
            label={t('review.questionnaires')}
            value={t('review.picked', { count: questionnaireCount })}
            t={t}
            onNavigate={onNavigate}
          />
          <ChecklistRow
            page='batch'
            label={t('review.schedule')}
            value={batchCountText(batchCount, t)}
            t={t}
            onNavigate={onNavigate}
          />
        </ul>
      </div>
      <div className='flex flex-col gap-4'>
        <div data-testid='review-preview' className='flex flex-col gap-4'>
          <h2 className='text-lg font-semibold'>{t('preview.heading')}</h2>
          {preview}
        </div>
      </div>
    </section>
  );
}
