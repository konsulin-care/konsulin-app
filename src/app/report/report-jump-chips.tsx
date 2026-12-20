'use client';

import { badgeVariants } from '@/components/ui/badge';
import { useTranslations } from '@/i18n';
import { cn } from '@/lib/utils';

/** A single questionnaire link target. */
export interface ReportJumpChipItem {
  questionnaireId: string;
  title: string;
}

/** Props for the report jump chips. */
export interface ReportJumpChipsProps {
  items: readonly ReportJumpChipItem[];
}

/**
 * Quick navigation chips linking to each questionnaire result card.
 *
 * @param props - The questionnaires to link to.
 * @returns The chip navigation, or null with fewer than two items.
 */
export function ReportJumpChips({ items }: Readonly<ReportJumpChipsProps>) {
  const t = useTranslations('common');

  if (items.length < 2) return null;

  return (
    <nav
      data-testid='report-jump-chips'
      aria-label={t('report.jump_label')}
      className='flex flex-wrap gap-2'
    >
      {items.map(item => (
        <a
          key={item.questionnaireId}
          href={`#result-${item.questionnaireId}`}
          className={cn(badgeVariants({ variant: 'outline' }), 'min-h-8')}
        >
          {item.title}
        </a>
      ))}
    </nav>
  );
}
