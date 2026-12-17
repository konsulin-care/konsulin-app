'use client';

import { useTranslations } from '@/i18n';
import { Ban, Code, EyeOff, SlidersHorizontal } from 'lucide-react';
import type { ComponentType } from 'react';
import SectionHeader from '../section-header';

/** Where a participant who feels heavy can find help. */
const FAQ_HELP_URL = 'https://konsulin.care/faq/#bantuan';

/** Public repository of the Konsulin platform. */
const REPO_URL = 'https://github.com/konsulin-care';

/** Repository label rendered as the open-platform anchor. */
const REPO_LABEL = 'github.com/konsulin-care';

/** Trust statement keys, in display order. */
type StatementKey =
  'statement_1' | 'statement_2' | 'statement_3' | 'statement_4';

/** One trust point: its message key and leading Lucide icon. */
interface TrustPoint {
  key: StatementKey;
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}

/** The four platform rules, in display order. */
const TRUST_POINTS: readonly TrustPoint[] = [
  { key: 'statement_1', icon: EyeOff },
  { key: 'statement_2', icon: SlidersHorizontal },
  { key: 'statement_3', icon: Ban },
  { key: 'statement_4', icon: Code }
];

/** Shared classes of a trust point body sentence. */
const BODY_CLASS = 'text-charcoal-700 text-sm leading-6';

/** Shared classes of an inline turquoise link. */
const LINK_CLASS =
  'text-turquoise-deep font-semibold underline underline-offset-4';

/**
 * Body of one trust point, with the open-platform repository rendered as an
 * anchor when the statement points at it.
 *
 * @param props - Statement key and its resolved body lead-in.
 * @returns The body content of the definition.
 */
function TrustBody({
  statement,
  lead
}: Readonly<{ statement: StatementKey; lead: string }>) {
  if (statement !== 'statement_4') return lead;

  return (
    <>
      {lead}{' '}
      <a href={REPO_URL} className={LINK_CLASS}>
        {REPO_LABEL}
      </a>
    </>
  );
}

/** Props of the participant home trust band. */
export interface TrustStripProps {
  /** Positional ordinal of the section, rendered zero-padded by the kicker. */
  number: number;
}

/**
 * Participant home trust band: what is true for every study on Konsulin,
 * shown as four icon-led definition pairs, followed by a hairline footer row
 * with the help link.
 *
 * @param props - Positional section ordinal.
 * @returns The trust band element.
 */
export default function TrustStrip({ number }: Readonly<TrustStripProps>) {
  const t = useTranslations('research');

  return (
    <section
      data-testid='trust-strip'
      aria-label={t('trust_strip.heading')}
      className='flex flex-col gap-4'
    >
      <SectionHeader number={number} label={t('trust_strip.kicker')} />
      <h2 className='text-foreground text-xl leading-tight font-semibold md:text-2xl'>
        {t('trust_strip.heading')}
      </h2>
      <dl className='grid gap-6 md:grid-cols-2'>
        {TRUST_POINTS.map(({ key, icon: Icon }) => (
          <div
            key={key}
            data-testid={`trust-point-${key}`}
            className='flex gap-3'
          >
            <Icon
              aria-hidden
              className='text-turquoise-deep mt-0.5 size-5 shrink-0'
            />
            <div className='flex flex-col gap-1'>
              <dt className='text-foreground text-sm font-semibold'>
                {t(`trust_strip.${key}_title`)}
              </dt>
              <dd className={BODY_CLASS}>
                <TrustBody
                  statement={key}
                  lead={t(`trust_strip.${key}_body`)}
                />
              </dd>
            </div>
          </div>
        ))}
      </dl>
      <div className='border-border border-t pt-4'>
        <a
          href={FAQ_HELP_URL}
          data-testid='trust-strip-help'
          className='text-turquoise-deep inline-flex min-h-11 items-center rounded-lg text-sm font-semibold underline underline-offset-4 hover:underline'
        >
          {t('trust_strip.help_link')}
        </a>
      </div>
    </section>
  );
}
