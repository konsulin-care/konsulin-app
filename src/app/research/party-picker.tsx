'use client';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useDebounce } from '@/hooks/useDebounce';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

/** Minimum trimmed query length before a party search is issued. */
const MIN_QUERY_LENGTH = 2;

/** Search results stay fresh for five minutes. */
const SEARCH_STALE_TIME = 5 * 60_000;

/** Debounce delay for a party search input, in milliseconds. */
const SEARCH_DEBOUNCE_MS = 300;

/** A selectable party reduced to its bare id and display name. */
export interface PartyOption {
  /** Bare resource id, written to the form and never a name. */
  readonly id: string;
  /** Display name used for the result row and the chip label. */
  readonly name: string;
}

/** Props of the searchable party picker. */
export interface PartyPickerProps {
  /** Input id, also used as the label target and query key. */
  readonly id: string;
  /** Field label rendered above the search input. */
  readonly label: string;
  /** Placeholder of the search input. */
  readonly searchPlaceholder: string;
  /** Message shown when a search returns nothing. */
  readonly emptyMessage: string;
  /** Search callback bound to one party kind. */
  readonly search: (query: string) => Promise<PartyOption[]>;
  /** Called with the picked option; labels are cached by the parent. */
  readonly onPick: (option: PartyOption) => void;
}

/**
 * Search input plus a result list for one party kind.
 *
 * Issues a search only when the debounced query is at least two characters
 * long, and clears the query after a pick so the next search starts fresh.
 *
 * @param props - picker id, labels, search callback and pick handler
 * @returns the search field and its result rows
 */
export default function PartyPicker({
  id,
  label,
  searchPlaceholder,
  emptyMessage,
  search,
  onPick
}: Readonly<PartyPickerProps>) {
  const [query, setQuery] = useState('');
  const trimmedQuery = useDebounce(query, SEARCH_DEBOUNCE_MS).trim();
  const enabled = trimmedQuery.length >= MIN_QUERY_LENGTH;

  const { data, isFetching } = useQuery<PartyOption[]>({
    queryKey: ['party-search', id, trimmedQuery],
    enabled,
    staleTime: SEARCH_STALE_TIME,
    queryFn: () => search(trimmedQuery)
  });
  const options = data ?? [];

  return (
    <div className='space-y-2'>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        value={query}
        placeholder={searchPlaceholder}
        className='text-foreground'
        onChange={event => setQuery(event.target.value)}
      />
      {enabled && !isFetching && options.length === 0 && (
        <p className='text-muted-foreground text-sm'>{emptyMessage}</p>
      )}
      {options.length > 0 && (
        <ul className='space-y-1'>
          {options.map(option => (
            <li key={option.id}>
              <button
                type='button'
                className='hover:bg-muted min-h-9 w-full rounded-md px-2 text-start text-sm'
                onClick={() => {
                  onPick(option);
                  setQuery('');
                }}
              >
                {option.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
