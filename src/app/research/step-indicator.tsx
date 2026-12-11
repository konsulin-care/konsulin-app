'use client';

import { useTranslations } from '@/i18n';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { FORM_PAGES, formPageUrl, type FormPage } from './form-pages';

/** Props of the wizard step indicator at the top of the study form. */
export interface StepIndicatorProps {
  page: FormPage;
  errorPages: FormPage[];
}

interface StepDefinition {
  page: FormPage;
  labelKey: string;
}

/** Wizard steps in form order, with their message keys. */
const STEPS: StepDefinition[] = [
  { page: 'title', labelKey: 'steps.details' },
  { page: 'questionnaire', labelKey: 'steps.questionnaires' },
  { page: 'batch', labelKey: 'steps.schedule' },
  { page: 'review', labelKey: 'steps.review' }
];

/** Pathname of the edit form, where every step is directly openable. */
const EDIT_PATHNAME = '/research/edit';

const TOTAL_STEPS = FORM_PAGES.length;

const STEP_BASE_CLASS =
  'flex min-h-11 min-w-0 items-center gap-2 rounded-md px-1 text-sm';

interface StepMarkerProps {
  index: number;
  label: string;
  current: boolean;
}

/**
 * Numbered dot plus label of one step.
 * @param props - step index, its label and whether it is the current step
 * @returns The step marker content
 */
function StepMarker({ index, label, current }: Readonly<StepMarkerProps>) {
  return (
    <>
      <span
        aria-hidden='true'
        className={`flex size-6 shrink-0 items-center justify-center rounded-full border text-xs md:hidden ${
          current
            ? 'border-primary bg-primary text-primary-foreground'
            : 'border-border text-muted-foreground'
        }`}
      >
        {index + 1}
      </span>
      <span className='hidden truncate md:inline'>{label}</span>
    </>
  );
}

interface ErrorDotProps {
  page: FormPage;
  errorText: string;
}

/**
 * Danger dot that flags a step with validation errors.
 * @param props - step page and its accessible error text
 * @returns The error marker with screen-reader text
 */
function ErrorDot({ page, errorText }: Readonly<ErrorDotProps>) {
  return (
    <span
      data-testid={`step-${page}-error`}
      className='text-destructive flex shrink-0 items-center'
    >
      <span aria-hidden='true' className='bg-destructive size-2 rounded-full' />
      <span className='sr-only'>{errorText}</span>
    </span>
  );
}

/**
 * Sticky wizard step indicator for the researcher create/edit study form.
 *
 * Edit mode links every step to its page; create mode links the current and
 * earlier steps and renders later steps disabled.
 *
 * @param props - current page and the pages that carry validation errors
 * @returns The step indicator
 */
export default function StepIndicator({
  page,
  errorPages
}: Readonly<StepIndicatorProps>): ReactNode {
  const t = useTranslations('research');
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentIndex = FORM_PAGES.indexOf(page);
  const isEdit = pathname === EDIT_PATHNAME;
  const currentLabel = t(STEPS[currentIndex]?.labelKey ?? STEPS[0].labelKey);
  const progressText = t('steps.progress', {
    index: currentIndex + 1,
    total: TOTAL_STEPS,
    label: currentLabel
  });

  return (
    <nav
      data-testid='step-indicator'
      aria-label={t('steps.aria')}
      className='bg-background sticky top-0 z-10 space-y-1 border-b py-2'
    >
      <ol className='flex items-center gap-1'>
        {STEPS.map((step, index) => {
          const label = t(step.labelKey);
          const current = step.page === page;
          const enabled = isEdit || index <= currentIndex;
          const errorText = `${label} ${t('steps.error')}`;
          const hasError = errorPages.includes(step.page);
          return (
            <li
              key={step.page}
              className='flex min-w-0 flex-1 items-center gap-1'
            >
              {enabled ? (
                <Link
                  data-testid={`step-${step.page}`}
                  href={formPageUrl(pathname, searchParams, step.page)}
                  aria-current={current ? 'step' : undefined}
                  className={`${STEP_BASE_CLASS} ${
                    current
                      ? 'text-foreground font-semibold'
                      : 'text-muted-foreground'
                  }`}
                >
                  <StepMarker index={index} label={label} current={current} />
                </Link>
              ) : (
                <span
                  data-testid={`step-${step.page}`}
                  aria-disabled='true'
                  className={`${STEP_BASE_CLASS} text-muted-foreground opacity-60`}
                >
                  <StepMarker index={index} label={label} current={false} />
                </span>
              )}
              {hasError && <ErrorDot page={step.page} errorText={errorText} />}
            </li>
          );
        })}
      </ol>
      <p
        className='text-muted-foreground text-xs md:hidden'
        data-testid='step-progress'
      >
        {progressText}
      </p>
    </nav>
  );
}
