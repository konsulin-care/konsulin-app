'use client';

import { useTranslations } from '@/i18n';
import type { ReactNode } from 'react';

/** Props of the research form's responsive stepper and preview layout. */
export interface ResearchFormLayoutProps {
  stepper: ReactNode;
  preview: ReactNode;
  showPreview: boolean;
  children: ReactNode;
}

const ROOT_CLASS =
  'lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8 xl:grid-cols-[13rem_minmax(0,42rem)_minmax(0,1fr)]';

const STEPPER_CLASS = 'lg:sticky lg:top-4 lg:self-start';

const FORM_CLASS = 'min-w-0 max-w-2xl space-y-4';

const PREVIEW_CLASS =
  'hidden xl:block xl:sticky xl:top-4 xl:self-start xl:max-h-[calc(100vh-2rem)] xl:overflow-y-auto';

/**
 * Lay out the research form steps with a sticky rail and an optional preview.
 * @param props - stepper rail, preview node, preview visibility and form content
 * @returns the responsive form layout
 */
export default function ResearchFormLayout({
  stepper,
  preview,
  showPreview,
  children
}: Readonly<ResearchFormLayoutProps>): ReactNode {
  const t = useTranslations('research');
  return (
    <div data-testid='research-form-layout' className={ROOT_CLASS}>
      <div data-testid='form-stepper' className={STEPPER_CLASS}>
        {stepper}
      </div>
      <div data-testid='form-fields' className={FORM_CLASS}>
        {children}
      </div>
      {showPreview && (
        <aside
          data-testid='live-preview'
          aria-label={t('preview.heading')}
          className={PREVIEW_CLASS}
        >
          {preview}
        </aside>
      )}
    </div>
  );
}
