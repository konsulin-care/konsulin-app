'use client';

import Link from 'next/link';
import { Fragment, type ReactNode } from 'react';
import { StepBadge, type StepDefinition, type StepState } from './step-badge';

/** One compact-bar item, derived from a wizard step. */
export interface StepCompactItem {
  step: StepDefinition;
  label: string;
  state: StepState;
  enabled: boolean;
  current: boolean;
  href: string;
}

/** Props of the compact below-lg stepper header. */
export interface StepCompactProps {
  items: StepCompactItem[];
  progressText: string;
}

interface CompactStepProps {
  item: StepCompactItem;
}

/**
 * One icon step of the compact bar. Enabled steps are links, later steps in
 * create mode are disabled spans. The current step shows its label text.
 *
 * @param props - compact item data
 * @returns The step icon, linked or disabled
 */
function CompactStep({ item }: Readonly<CompactStepProps>) {
  const { step, label, state, enabled, current, href } = item;
  const content = (
    <>
      <StepBadge step={step} state={state} />
      {current ? (
        <span className='truncate text-sm font-semibold'>{label}</span>
      ) : (
        <span className='sr-only'>{label}</span>
      )}
    </>
  );
  const className = `flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 px-1 ${
    current ? 'text-foreground' : 'text-muted-foreground'
  }`;
  const testId = `step-compact-${step.page}`;

  if (enabled) {
    return (
      <Link
        data-testid={testId}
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
      data-testid={testId}
      aria-disabled='true'
      className={`${className} opacity-60`}
    >
      {content}
    </span>
  );
}

/**
 * Sticky compact stepper for screens below lg: every step as an icon badge
 * joined by a hairline, the current step also showing its label, plus the
 * plain "Step x of y" progress text.
 *
 * @param props - compact items and the progress text
 * @returns The compact stepper header
 */
export default function StepCompact({
  items,
  progressText
}: Readonly<StepCompactProps>): ReactNode {
  return (
    <div data-testid='step-compact' className='space-y-1'>
      <p data-testid='step-progress' className='text-muted-foreground text-xs'>
        {progressText}
      </p>
      <div className='flex items-center'>
        {items.map((item, index) => (
          <Fragment key={item.step.page}>
            {index > 0 && (
              <span aria-hidden='true' className='bg-border h-px flex-1' />
            )}
            <CompactStep item={item} />
          </Fragment>
        ))}
      </div>
    </div>
  );
}
