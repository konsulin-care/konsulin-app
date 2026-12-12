'use client';

import { CircleCheck } from 'lucide-react';
import type { ComponentType } from 'react';
import type { FormPage } from './form-pages';

/** Lucide icon rendered for a wizard step. */
export type StepIcon = ComponentType<{
  className?: string;
  'aria-hidden'?: boolean;
}>;

/** One wizard step in form order. */
export interface StepDefinition {
  page: FormPage;
  labelKey: string;
  icon: StepIcon;
}

/** Visual state of a step badge. */
export type StepState = 'current' | 'done' | 'error' | 'upcoming';

/** Shared layout classes of every step badge. */
export const BADGE_BASE =
  'flex size-7 shrink-0 items-center justify-center rounded-full border bg-card';

/**
 * State-specific badge classes. Tint marks current and done steps and always
 * pairs with a turquoise-deep ring or the charcoal check icon.
 */
export const BADGE_CLASS: Record<StepState, string> = {
  current: 'border-ring bg-accent text-foreground ring-2 ring-ring/30',
  done: 'border-ring bg-accent text-foreground',
  error: 'border-destructive/40 bg-card text-destructive',
  upcoming: 'border-border bg-card text-muted-foreground'
};

/**
 * Resolve the visual state of one step.
 *
 * @param index - Zero-based step index
 * @param currentIndex - Zero-based index of the current step
 * @param hasError - Whether the step carries validation errors
 * @returns The badge state
 */
export function resolveState(
  index: number,
  currentIndex: number,
  hasError: boolean
): StepState {
  if (hasError) {
    return 'error';
  }
  if (index === currentIndex) {
    return 'current';
  }
  return index < currentIndex ? 'done' : 'upcoming';
}

/** Props of the circular step badge. */
export interface StepBadgeProps {
  step: StepDefinition;
  state: StepState;
}

/**
 * Circular icon badge of one step.
 *
 * @param props - step definition and its resolved state
 * @returns The step badge
 */
export function StepBadge({ step, state }: Readonly<StepBadgeProps>) {
  const Icon = state === 'done' ? CircleCheck : step.icon;
  return (
    <span aria-hidden='true' className={`${BADGE_BASE} ${BADGE_CLASS[state]}`}>
      <Icon className='size-4' aria-hidden={true} />
    </span>
  );
}
