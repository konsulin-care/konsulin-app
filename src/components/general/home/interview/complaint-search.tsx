'use client';

import { badgeVariants } from '@/components/ui/badge';
import { useTranslations } from '@/i18n';
import { cn } from '@/lib/utils';
import type { ChiefComplaint } from '@/types/recommendation-interview';
import {
  getQuickComplaints,
  resolveLabel,
  searchChiefComplaints
} from '@/utils/recommendation-interview';
import { SearchIcon, X } from 'lucide-react';
import { useMemo, useState } from 'react';

interface ComplaintSearchProps {
  /** Called with the chosen complaint from a chip or suggestion. */
  onSelect: (complaint: ChiefComplaint) => void;
}

/**
 * Chief-complaint entry: search bar with auto-suggest plus top-5 quick chips.
 *
 * Search matches English + Indonesian labels and synonyms from the decision
 * tree. A dead-end query shows a graceful fallback instead of a blank list.
 *
 * @param props.onSelect - Emits the complaint the user picks
 */
export function ComplaintSearch({ onSelect }: Readonly<ComplaintSearchProps>) {
  const t = useTranslations('interview');
  const [query, setQuery] = useState('');

  const suggestions = useMemo(() => searchChiefComplaints(query), [query]);
  const quickChips = useMemo(() => getQuickComplaints(), []);
  const searching = query.trim().length > 0;
  const deadEnd = searching && suggestions.length === 0;

  return (
    <div>
      <div className='relative'>
        <SearchIcon
          className='text-muted-foreground absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2'
          aria-hidden='true'
        />
        <input
          type='search'
          value={query}
          onChange={event => {
            setQuery(event.target.value);
          }}
          placeholder={t('search_placeholder')}
          aria-label={t('search_label')}
          className='border-input bg-card focus:border-turquoise-deep w-full rounded-full border py-2.5 pr-10 pl-10 text-[14px] outline-none'
        />
        {searching && (
          <button
            type='button'
            aria-label={t('clear_search')}
            onClick={() => {
              setQuery('');
            }}
            className='text-muted-foreground absolute top-1/2 right-3 -translate-y-1/2'
          >
            <X className='h-4 w-4' aria-hidden='true' />
          </button>
        )}
      </div>

      {deadEnd && (
        <p className='bg-muted text-charcoal-700 mt-3 rounded-lg p-3 text-center text-[12px]'>
          {t('no_match_hint')}
        </p>
      )}

      {searching && !deadEnd && suggestions.length > 0 && (
        <ul className='mt-3 flex flex-col gap-2'>
          {suggestions.map(complaint => (
            <li key={complaint.id}>
              <button
                type='button'
                onClick={() => {
                  onSelect(complaint);
                }}
                className='border-border bg-card hover:border-turquoise-deep w-full rounded-lg border px-4 py-3 text-left text-[14px]'
              >
                {resolveLabel(complaint, t)}
              </button>
            </li>
          ))}
        </ul>
      )}

      {!searching && (
        <div className='mt-3'>
          <p className='text-muted-foreground mb-2 text-[12px] font-semibold'>
            {t('popular_concerns')}
          </p>
          <div className='flex flex-wrap gap-2'>
            {quickChips.map(complaint => (
              <button
                key={complaint.id}
                type='button'
                onClick={() => {
                  onSelect(complaint);
                }}
                className={cn(
                  badgeVariants({ variant: 'outline' }),
                  'bg-card text-charcoal-700 hover:border-turquoise-deep hover:text-turquoise-deep'
                )}
              >
                {resolveLabel(complaint, t)}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default ComplaintSearch;
