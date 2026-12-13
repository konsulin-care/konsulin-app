'use client';

import { useTranslations } from '@/i18n';
import { useId, useState } from 'react';

export interface StudyDescriptionProps {
  description: string;
}

/** Character count above which the description is clamped and toggled. */
const CLAMP_THRESHOLD = 200;

/**
 * Renders the study description, clamping long text to three lines with a
 * read-more toggle and showing short text in full.
 * @param props - the description text
 * @returns the description block
 */
export default function StudyDescription(
  props: Readonly<StudyDescriptionProps>
) {
  const t = useTranslations('research');
  const [expanded, setExpanded] = useState(false);
  const contentId = useId();
  const isLong = props.description.length > CLAMP_THRESHOLD;
  return (
    <div className='flex flex-col gap-1'>
      <p
        id={contentId}
        className={isLong && !expanded ? 'line-clamp-3 text-sm' : 'text-sm'}
      >
        {props.description}
      </p>
      {isLong ? (
        <button
          type='button'
          aria-expanded={expanded}
          aria-controls={contentId}
          onClick={() => setExpanded(current => !current)}
          className='text-muted-foreground hover:text-foreground w-fit text-sm font-medium transition-colors motion-reduce:transition-none'
        >
          {expanded ? t('overview.read_less') : t('overview.read_more')}
        </button>
      ) : null}
    </div>
  );
}
