'use client';

import { Card, CardContent, CardHeader } from '@/components/ui/card';
import type { ReactNode } from 'react';

/** Props of one titled group of form fields. */
export interface FormSectionProps {
  /** Section heading, already translated by the caller. */
  readonly title: string;
  /** Optional one-line explanation shown under the heading. */
  readonly hint?: string;
  /** Fields belonging to the section. */
  readonly children: ReactNode;
}

/**
 * Card wrapper for a titled group of form fields.
 *
 * The heading is always an h2 so sections form a predictable outline, and the
 * optional hint sits directly below it as one line of muted text.
 *
 * @param props - section title, optional hint and the fields to render
 * @returns the section card
 */
export function FormSection({
  title,
  hint,
  children
}: Readonly<FormSectionProps>) {
  return (
    <Card>
      <CardHeader className='space-y-1 p-4'>
        <h2 className='text-base font-semibold'>{title}</h2>
        {hint && <p className='text-muted-foreground text-xs'>{hint}</p>}
      </CardHeader>
      <CardContent className='space-y-4 p-4 pt-0'>{children}</CardContent>
    </Card>
  );
}
