'use client';

import SectionHeader from '@/app/research/section-header';
import { useTranslations } from '@/i18n';
import type enResearch from '@/messages/en/research.json';

/** Kinds of section heading rendered by the participant home. */
export type HomeSectionKind =
  'up-next' | 'your-studies' | 'open-to-join' | 'learning';

/** The home_intro message keys, kept literal so t() can check them. */
type HomeIntroKey = keyof (typeof enResearch)['home_intro'];

/** Props of a participant home section heading. */
export interface HomeSectionHeadingProps {
  /** Which section the heading labels. */
  kind: HomeSectionKind;
  /** Positional ordinal of the section, rendered zero-padded. */
  number: number;
  /** Number of joined studies, used by the your-studies heading. */
  count?: number;
}

/** Message key and count flag of a section heading. */
type SectionSpec =
  | { key: 'heading_your_studies'; usesCount: true }
  | {
      key: Exclude<HomeIntroKey, 'heading_your_studies'>;
      usesCount: false;
    };

const SECTIONS: Record<HomeSectionKind, SectionSpec> = {
  'up-next': { key: 'heading_up_next', usesCount: false },
  'your-studies': { key: 'heading_your_studies', usesCount: true },
  'open-to-join': { key: 'heading_open_to_join', usesCount: false },
  learning: { key: 'heading_learning', usesCount: false }
};

/**
 * Participant home intro: the page's single h1 title plus the platform
 * sentence that explains how every study runs on Konsulin.
 *
 * @returns The intro header element.
 */
export default function HomeIntro() {
  const t = useTranslations('research');

  return (
    <header data-testid='home-intro' className='flex flex-col gap-3'>
      <h1
        data-testid='home-intro-title'
        className='text-foreground text-2xl leading-tight font-bold'
      >
        {t('home_intro.title')}
      </h1>
      <p className='text-charcoal-700 text-sm leading-relaxed'>
        {t('home_intro.platform')}
      </p>
    </header>
  );
}

/**
 * Labelled section heading of the participant home, using the shared
 * numbered section divider style. The ordinal is positional: the page passes
 * the position of the section among the ones it actually renders.
 *
 * @param props - Section kind, positional ordinal and, for your-studies, the
 *   joined count.
 * @returns The numbered section heading.
 */
export function HomeSectionHeading({
  kind,
  number,
  count
}: Readonly<HomeSectionHeadingProps>) {
  const t = useTranslations('research');
  const section = SECTIONS[kind];
  const label = section.usesCount
    ? t(`home_intro.${section.key}`, { count: count ?? 0 })
    : t(`home_intro.${section.key}`);

  return <SectionHeader number={number} label={label} />;
}
