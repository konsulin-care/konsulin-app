'use client';

import { Button } from '@/components/ui/button';
import { useTranslations } from '@/i18n';
import Link from 'next/link';

/**
 * Researcher home get-started card: the three steps of running a study and the
 * single action that registers the first one.
 *
 * @returns The get-started card element.
 */
export default function GetStartedCard() {
  const t = useTranslations('research');
  const steps = [
    t('get_started.step_register'),
    t('get_started.step_batches'),
    t('get_started.step_share')
  ];

  return (
    <section
      data-testid='get-started-card'
      className='border-border bg-card flex flex-col gap-4 rounded-lg border p-4'
    >
      <ol className='text-charcoal-700 flex list-decimal flex-col gap-2 pl-5 text-sm'>
        {steps.map(step => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <Button asChild variant='action' className='self-start'>
        <Link href='/research/register?page=title'>
          {t('get_started.register_study')}
        </Link>
      </Button>
    </section>
  );
}
