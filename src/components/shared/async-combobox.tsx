'use client';

import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from '@/components/ui/popover';
import { ChevronDown, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import AsyncComboboxList, {
  type AsyncComboboxListProps,
  type AsyncComboboxOption
} from './async-combobox-list';

export interface AsyncComboboxProps {
  id: string;
  label: string;
  placeholder: string;
  multiple?: boolean;
  selected: readonly AsyncComboboxOption[];
  /** Remote search results for the current `query`. */
  options: readonly AsyncComboboxOption[];
  query: string;
  onQueryChange: (query: string) => void;
  onSelect: (option: AsyncComboboxOption) => void;
  onRemove: (id: string) => void;
  loading?: boolean;
  emptyMessage?: string;
  status?: ReactNode;
  /** Action row rendered after the list, e.g. "+ Add ...". */
  footer?: ReactNode;
  /** Maximum remote results rendered below the selected picks. */
  maxResults?: number;
}

const DEFAULT_MAX_RESULTS = 10;
const DEFAULT_EMPTY_MESSAGE = 'No results found.';

/** Field shell styling shared with the Input component. */
const FIELD_CLASS_NAME =
  'border-input bg-card flex min-h-11 w-full flex-wrap items-center gap-1.5 rounded-lg border px-2 py-1.5 text-sm focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2';

/**
 * Async search combobox: selected entries render as removable pills inside an
 * Input-like field; the field opens a popover with a cmdk list of selected
 * picks first, then remote search results, then an optional footer row.
 *
 * Single mode picks one option and closes; multi mode keeps the list open and
 * picking a selected option removes it.
 *
 * @param props - See {@link AsyncComboboxProps}.
 * @returns The field with its popover list.
 */
export default function AsyncCombobox(props: AsyncComboboxProps): ReactNode {
  const {
    id,
    label,
    placeholder,
    multiple = false,
    selected,
    options,
    query,
    onQueryChange,
    onSelect,
    onRemove,
    loading,
    emptyMessage = DEFAULT_EMPTY_MESSAGE,
    status,
    footer,
    maxResults = DEFAULT_MAX_RESULTS
  } = props;
  const [open, setOpen] = useState(false);

  /** Toggle in multi mode, replace-and-close in single mode. */
  const handlePick = (option: AsyncComboboxOption): void => {
    const isSelected = selected.some(item => item.id === option.id);
    if (multiple) {
      if (isSelected) onRemove(option.id);
      else onSelect(option);
      return;
    }
    onSelect(option);
    onQueryChange('');
    setOpen(false);
  };

  const listProps: AsyncComboboxListProps = {
    query,
    onQueryChange,
    placeholder,
    multiple,
    selected,
    options,
    maxResults,
    loading,
    emptyMessage,
    status,
    footer,
    onPick: handlePick
  };

  return (
    <div className={FIELD_CLASS_NAME}>
      {selected.map(option => (
        <span
          key={option.id}
          className='bg-secondary text-secondary-foreground inline-flex max-w-full items-center gap-1 rounded-md px-2 py-0.5 text-xs'
        >
          <span className='truncate'>{option.label}</span>
          <button
            type='button'
            aria-label={`Remove ${option.label}`}
            className='text-muted-foreground hover:text-foreground shrink-0 rounded-sm outline-none focus-visible:ring-2'
            onClick={() => {
              onRemove(option.id);
            }}
          >
            <X className='h-3 w-3' />
          </button>
        </span>
      ))}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type='button'
            id={id}
            role='combobox'
            aria-expanded={open}
            aria-label={label}
            className='text-muted-foreground flex h-8 min-w-0 flex-1 items-center justify-between gap-2 rounded-md px-1 text-left text-sm outline-none'
          >
            <span className='truncate'>{placeholder}</span>
            <ChevronDown className='h-4 w-4 shrink-0 opacity-50' />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align='start'
          className='w-[var(--radix-popover-trigger-width)] overflow-hidden p-0'
        >
          <AsyncComboboxList {...listProps} />
        </PopoverContent>
      </Popover>
    </div>
  );
}

export { type AsyncComboboxOption } from './async-combobox-list';
