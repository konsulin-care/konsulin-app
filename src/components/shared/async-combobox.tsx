'use client';

import { useAppDrawerHost } from '@/components/ui/app-drawer';
import { Drawer, DrawerContent } from '@/components/ui/drawer';
import { Label } from '@/components/ui/label';
import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from '@/components/ui/popover';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { ChevronDown, X } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import AsyncComboboxList, {
  type AsyncComboboxListProps,
  type AsyncComboboxOption
} from './async-combobox-list';

export interface AsyncComboboxProps {
  id: string;
  label: string;
  /** Muted helper line rendered under the label. */
  hint?: string;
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
/** Below this width the field opens a bottom sheet instead of a popover. */
const MOBILE_QUERY = '(max-width: 767px)';

/** Field shell styling shared with the Input component. */
const FIELD_CLASS_NAME =
  'border-input bg-card flex min-h-11 w-full items-center gap-1.5 rounded-lg border px-2 py-1.5 text-sm focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2';

/** Full-width trigger row; never shrinks to share space with chips. */
const TRIGGER_CLASS_NAME =
  'flex h-11 w-full min-w-0 flex-1 items-center justify-between gap-2 rounded-md px-1 text-left text-sm outline-none';

/** Muted chip with a hairline border; never uses the action-button tint. */
const CHIP_CLASS_NAME =
  'bg-muted text-foreground border-border inline-flex max-w-full items-center gap-1 rounded-md border px-2 py-1 text-xs';

const CLEAR_BUTTON_CLASS_NAME =
  'text-muted-foreground hover:text-foreground inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring';

/**
 * Async search combobox: a labelled full-width trigger opens a popover with a
 * cmdk list of selected picks first, then remote search results, then an
 * optional footer row. Multi-select picks render as removable chips on their
 * own row below the field.
 *
 * Single mode picks one option, closes the list and shows the selected label in
 * the trigger with a clear button; multi mode keeps the list open and picking a
 * selected option removes it.
 *
 * @param props - See {@link AsyncComboboxProps}.
 * @returns The labelled field with its popover list.
 */
export default function AsyncCombobox(props: AsyncComboboxProps): ReactNode {
  const {
    id,
    label,
    hint,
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
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const host = useAppDrawerHost();
  // cmdk generates the listbox id and overwrites any id prop, so the trigger's
  // aria-controls is filled in from the rendered element when the list mounts.
  // Radix mounts the popover content after the open render, so a callback ref
  // is used instead of an effect keyed on `open`.
  const [listboxId, setListboxId] = useState<string>();

  /** Capture the generated listbox id once the list node is attached. */
  const attachList = useCallback((node: HTMLDivElement | null): void => {
    if (!node) return;
    setListboxId(current => (current === node.id ? current : node.id));
  }, []);

  // Suspend the host AppDrawer while the mobile sheet is open above it. Every
  // close path (pick, drag, Escape, backdrop) funnels through `setOpen`, so one
  // effect covers them all. Outside an AppDrawer the host is a no-op.
  useEffect(() => {
    if (!isMobile) return;
    if (open) host.suspend();
    else host.resume();
  }, [isMobile, open, host]);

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
    listRef: attachList,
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

  const singleValue = multiple ? undefined : selected[0];
  const displayValue = singleValue ? singleValue.label : placeholder;
  const triggerTextClass = singleValue
    ? 'text-foreground truncate'
    : 'text-muted-foreground truncate';

  const trigger = (
    <button
      type='button'
      id={id}
      role='combobox'
      aria-expanded={open}
      aria-controls={open ? listboxId : undefined}
      aria-haspopup='listbox'
      aria-label={label}
      className={TRIGGER_CLASS_NAME}
      onClick={() => {
        setOpen(true);
      }}
    >
      <span className={triggerTextClass}>{displayValue}</span>
      <ChevronDown className='h-4 w-4 shrink-0 opacity-50' />
    </button>
  );

  const clearButton =
    singleValue === undefined ? null : (
      <button
        type='button'
        aria-label={`Remove ${singleValue.label}`}
        className={CLEAR_BUTTON_CLASS_NAME}
        onClick={() => {
          onRemove(singleValue.id);
        }}
      >
        <X className='h-4 w-4' />
      </button>
    );

  const list = isMobile ? (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerContent className='min-h-[40dvh]'>
        <div className='[&_[data-cmdk-input-wrapper]]:bg-card [&_[data-cmdk-input-wrapper]]:sticky [&_[data-cmdk-input-wrapper]]:top-0 [&_[data-cmdk-input-wrapper]]:z-10'>
          <AsyncComboboxList {...listProps} />
        </div>
      </DrawerContent>
    </Drawer>
  ) : (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align='start'
        className='w-[var(--radix-popover-trigger-width)] overflow-hidden p-0'
      >
        <AsyncComboboxList {...listProps} />
      </PopoverContent>
    </Popover>
  );

  return (
    <div className='space-y-2'>
      <div className='space-y-1'>
        <Label htmlFor={id}>{label}</Label>
        {hint ? <p className='text-muted-foreground text-xs'>{hint}</p> : null}
      </div>
      <div className={FIELD_CLASS_NAME} data-slot='async-combobox-field'>
        {isMobile ? (
          <>
            <div className='flex w-full min-w-0 items-center gap-1'>
              {trigger}
              {clearButton}
            </div>
            {list}
          </>
        ) : (
          <div className='flex w-full min-w-0 items-center gap-1'>
            {list}
            {clearButton}
          </div>
        )}
      </div>
      {multiple && selected.length > 0 ? (
        <div
          data-slot='async-combobox-chips'
          className='flex flex-wrap gap-1.5'
        >
          {selected.map(option => (
            <span key={option.id} className={CHIP_CLASS_NAME}>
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
        </div>
      ) : null}
    </div>
  );
}

export { type AsyncComboboxOption } from './async-combobox-list';
