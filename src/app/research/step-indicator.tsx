'use client';

import { useTranslations } from '@/i18n';
import {
  CalendarDays,
  CircleAlert,
  ClipboardList,
  FileText,
  ListChecks
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { FORM_PAGES, formPageUrl, type FormPage } from './form-pages';
import {
  resolveState,
  StepBadge,
  type StepDefinition,
  type StepState
} from './step-badge';

/** Props of the wizard step indicator at the top of the study form. */
export interface StepIndicatorProps {
  page: FormPage;
  errorPages: FormPage[];
}

/** Wizard steps in form order, with their message keys and icons. */
const STEPS: StepDefinition[] = [
  { page: 'title', labelKey: 'steps.details', icon: FileText },
  {
    page: 'questionnaire',
    labelKey: 'steps.questionnaires',
    icon: ClipboardList
  },
  { page: 'batch', labelKey: 'steps.schedule', icon: CalendarDays },
  { page: 'review', labelKey: 'steps.review', icon: ListChecks }
];

/** Pathname of the edit form, where every step is directly openable. */
const EDIT_PATHNAME = '/research/edit';

const TOTAL_STEPS = FORM_PAGES.length;

interface StepErrorProps {
  page: FormPage;
  text: string;
}

/**
 * Alert icon that flags a step with validation errors.
 *
 * @param props - step page and its accessible error text
 * @returns The error marker with screen-reader text
 */
function StepError({ page, text }: Readonly<StepErrorProps>) {
  return (
    <span
      data-testid={`step-${page}-error`}
      className='text-destructive mt-1.5 flex shrink-0 items-center'
    >
      <CircleAlert className='size-4' aria-hidden={true} />
      <span className='sr-only'>{text}</span>
    </span>
  );
}

interface StepItemProps {
  step: StepDefinition;
  label: string;
  state: StepState;
  enabled: boolean;
  current: boolean;
  href: string;
  completeText: string;
  errorText: string;
}

/**
 * One linked (or disabled) step of the vertical rail.
 *
 * @param props - step data, state and navigation target
 * @returns The step item content
 */
function StepItem(props: Readonly<StepItemProps>) {
  const { step, label, state, enabled, current, href, completeText } = props;
  const content = (
    <>
      <StepBadge step={step} state={state} />
      <span className='truncate text-sm'>{label}</span>
      {state === 'done' && <span className='sr-only'>{completeText}</span>}
    </>
  );
  const className = `flex min-h-11 min-w-0 items-center gap-3 px-1 ${
    current ? 'text-foreground font-semibold' : 'text-muted-foreground'
  }`;

  if (enabled) {
    return (
      <Link
        data-testid={`step-${step.page}`}
        href={href}
        aria-current={current ? 'step' : undefined}
        className={className}
      >
        {content}
      </Link>
    );
  }
  return (
    <span
      data-testid={`step-${step.page}`}
      aria-disabled='true'
      className={`${className} opacity-60`}
    >
      {content}
    </span>
  );
}

/**
 * Sticky wizard step indicator for the researcher create/edit study form.
 *
 * Large screens show a vertical rail of icon steps connected by a line.
 * Smaller screens show a compact header with the current step, its progress
 * text and a progress bar. Edit mode links every step to its page; create mode
 * links the current and earlier steps and renders later steps disabled.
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
  const currentStep = STEPS[currentIndex] ?? STEPS[0];
  const currentLabel = t(currentStep.labelKey);
  const progressText = t('steps.progress', {
    index: currentIndex + 1,
    total: TOTAL_STEPS,
    label: currentLabel
  });
  const CurrentIcon = currentStep.icon;

  return (
    <nav
      data-testid='step-indicator'
      aria-label={t('steps.aria')}
      className='bg-background sticky top-0 z-10 border-b py-2 lg:border-b-0 lg:py-0'
    >
      <div
        className='bg-background sticky top-0 z-10 space-y-1 lg:hidden'
        data-testid='step-compact'
      >
        <div className='flex items-center gap-2'>
          <span className='bg-primary text-primary-foreground flex size-7 shrink-0 items-center justify-center rounded-full'>
            <CurrentIcon className='size-4' aria-hidden={true} />
          </span>
          <p
            className='text-muted-foreground text-xs'
            data-testid='step-progress'
          >
            {progressText}
          </p>
        </div>
        <div
          role='progressbar'
          aria-valuemin={1}
          aria-valuenow={currentIndex + 1}
          aria-valuemax={TOTAL_STEPS}
          className='bg-muted h-1 w-full overflow-hidden rounded-full'
        >
          <div
            className='bg-primary h-full transition-all'
            style={{ width: `${((currentIndex + 1) / TOTAL_STEPS) * 100}%` }}
          />
        </div>
      </div>

      <ol className='hidden lg:flex lg:flex-col'>
        {STEPS.map((step, index) => {
          const label = t(step.labelKey);
          const current = step.page === page;
          const enabled = isEdit || index <= currentIndex;
          const hasError = errorPages.includes(step.page);
          const state = resolveState(index, currentIndex, hasError);
          return (
            <li key={step.page} className='relative flex items-start gap-2'>
              {index < STEPS.length - 1 && (
                <span
                  aria-hidden='true'
                  data-testid='step-connector'
                  className='bg-border absolute top-9 -bottom-2 left-4.5 w-px -translate-x-1/2'
                />
              )}
              <div className='relative flex-1'>
                <StepItem
                  step={step}
                  label={label}
                  state={state}
                  enabled={enabled}
                  current={current}
                  href={formPageUrl(pathname, searchParams, step.page)}
                  completeText={t('steps.complete')}
                  errorText={`${label} ${t('steps.error')}`}
                />
              </div>
              {hasError && (
                <StepError
                  page={step.page}
                  text={`${label} ${t('steps.error')}`}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
