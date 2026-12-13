import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { useTranslations } from '@/i18n';
import { cn } from '@/lib/utils';
import type { LucideIcon } from 'lucide-react';
import { Lightbulb, ShieldCheck, Sparkles, TrendingUp } from 'lucide-react';
import type { GetBackItem } from './study-facts';

export interface StudyBenefitsProps {
  items: GetBackItem[];
}

const BENEFIT_ICONS: Record<GetBackItem, LucideIcon> = {
  personal: Sparkles,
  comparison: TrendingUp,
  findings: Lightbulb
};

/**
 * Renders the study benefits as outcome cards with a tinted icon each,
 * followed by the anonymity badge.
 * @param props - get-back item keys in display order
 * @returns the benefits section, or null when there are no items
 */
export default function StudyBenefits(props: Readonly<StudyBenefitsProps>) {
  const t = useTranslations('research');
  if (props.items.length === 0) return null;
  return (
    <section className='flex flex-col gap-3'>
      <h3 className='text-sm font-semibold'>
        {t('overview.benefits_heading')}
      </h3>
      <div className='grid grid-cols-1 gap-3 @xl:grid-cols-2 @3xl:grid-cols-3'>
        {props.items.map(item => {
          const Icon = BENEFIT_ICONS[item];
          return (
            <Card
              key={item}
              data-testid={`benefit-card-${item}`}
              className='flex items-start gap-3 p-4 transition-shadow motion-reduce:transition-none'
            >
              <span
                aria-hidden='true'
                className={cn(
                  'bg-accent text-turquoise-deep ring-turquoise-deep/40',
                  'flex h-10 w-10 shrink-0 items-center justify-center rounded-full ring-1'
                )}
              >
                <Icon className='h-5 w-5' />
              </span>
              <div className='flex min-w-0 flex-col gap-1'>
                <span className='font-medium'>
                  {t(`overview.benefit_${item}_title`)}
                </span>
                <span className='text-muted-foreground text-sm'>
                  {t(`overview.benefit_${item}_body`)}
                </span>
              </div>
            </Card>
          );
        })}
      </div>
      <Badge
        variant='secondary'
        data-testid='benefit-anonymous-badge'
        className='gap-1.5 self-start py-1'
      >
        <ShieldCheck aria-hidden='true' className='h-3.5 w-3.5' />
        {t('overview.anonymous_badge')}
      </Badge>
    </section>
  );
}
