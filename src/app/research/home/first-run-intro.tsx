'use client';

import { Button } from '@/components/ui/button';
import { useTranslations } from '@/i18n';
import Link from 'next/link';

/**
 * Participant home card shown to a visitor who has not joined any study yet.
 * It sits directly above the open-to-join catalogue so "pick one below"
 * points at the section underneath.
 *
 * @returns The first-run card element.
 */
export default function FirstRunIntro() {
  const t = useTranslations('research');

  return (
    <section
      data-testid='home-first-run'
      className='border-border bg-card flex flex-col gap-3 rounded-lg border p-4'
    >
      <p className='text-charcoal-700 text-sm'>
        {t('home_intro.first_run_body')}
      </p>
      <Button variant='link' asChild className='self-start'>
        <Link href='/studies'>{t('up_next.browse')}</Link>
      </Button>
    </section>
  );
}
