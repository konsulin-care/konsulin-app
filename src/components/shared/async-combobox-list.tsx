'use client';

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList
} from '@/components/ui/command';
import { Check } from 'lucide-react';
import { useMemo, type ReactNode, type Ref } from 'react';

/** A single remote organization/person option shown in the combobox. */
export interface AsyncComboboxOption {
  id: string;
  label: string;
  /** Optional muted second line, e.g. a city or affiliation. */
  description?: string;
}

export interface AsyncComboboxListProps {
  /**
   * Ref to the cmdk listbox element. cmdk generates the listbox id itself and
   * overwrites any `id` prop, so the caller reads the rendered id from here.
   */
  readonly listRef?: Ref<HTMLDivElement>;
  readonly query: string;
  readonly onQueryChange: (query: string) => void;
  readonly placeholder: string;
  readonly multiple: boolean;
  readonly selected: readonly AsyncComboboxOption[];
  readonly options: readonly AsyncComboboxOption[];
  readonly maxResults: number;
  readonly loading?: boolean;
  readonly emptyMessage: string;
  readonly status?: ReactNode;
  readonly footer?: ReactNode;
  readonly onPick: (option: AsyncComboboxOption) => void;
}

/**
 * Render one cmdk row: optional checkmark, label and muted description.
 *
 * @param option - Option to render.
 * @param marked - Whether the option is currently selected.
 * @param onPick - Callback fired when the row is activated.
 * @returns The cmdk item node.
 */
function renderRow(
  option: AsyncComboboxOption,
  marked: boolean,
  onPick: (option: AsyncComboboxOption) => void
): ReactNode {
  return (
    <CommandItem
      key={option.id}
      value={option.id}
      aria-selected={marked}
      onSelect={() => {
        onPick(option);
      }}
    >
      {marked && <Check className='mr-2 h-4 w-4 shrink-0' />}
      <span className='flex min-w-0 flex-col'>
        <span className='truncate'>{option.label}</span>
        {option.description !== undefined && (
          <span className='text-muted-foreground truncate text-xs'>
            {option.description}
          </span>
        )}
      </span>
    </CommandItem>
  );
}

/**
 * Search input plus cmdk list shared by the desktop popover and (later) the
 * mobile sheet. Filtering is disabled: results come from the remote query.
 *
 * Order: selected options (checkmarked) first, then remote results not already
 * selected, capped at `maxResults`, then the caller's footer row.
 */
export default function AsyncComboboxList({
  listRef,
  query,
  onQueryChange,
  placeholder,
  selected,
  options,
  maxResults,
  loading,
  emptyMessage,
  status,
  footer,
  onPick
}: AsyncComboboxListProps): ReactNode {
  const selectedIds = useMemo(
    () => new Set(selected.map(option => option.id)),
    [selected]
  );
  const results = useMemo(() => {
    const seen = new Set<string>();
    const remaining: AsyncComboboxOption[] = [];
    for (const option of options) {
      if (selectedIds.has(option.id) || seen.has(option.id)) continue;
      seen.add(option.id);
      remaining.push(option);
    }
    return remaining.slice(0, maxResults);
  }, [maxResults, options, selectedIds]);

  return (
    <Command shouldFilter={false}>
      <CommandInput
        value={query}
        onValueChange={onQueryChange}
        placeholder={placeholder}
      />
      <CommandList ref={listRef} aria-busy={loading}>
        {status}
        <CommandEmpty>{emptyMessage}</CommandEmpty>
        <CommandGroup>
          {selected.map(option => renderRow(option, true, onPick))}
          {results.map(option => renderRow(option, false, onPick))}
        </CommandGroup>
      </CommandList>
      {footer}
    </Command>
  );
}
