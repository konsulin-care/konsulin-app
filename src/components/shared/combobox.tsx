'use client';

import { useAppDrawerHost } from '@/components/ui/app-drawer';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList
} from '@/components/ui/command';
import { Drawer, DrawerContent } from '@/components/ui/drawer';
import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from '@/components/ui/popover';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useTranslations } from '@/i18n';
import { cn } from '@/lib/utils';
import { Check, ChevronDown, Loader2 } from 'lucide-react';
import {
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode
} from 'react';

/** Shape accepted by the combobox: at minimum a code and a display name. */
export type ComboboxOption = {
  code: string;
  name: string;
  group?: string;
  searchText?: string;
};
type BaseProps = {
  readonly options: readonly ComboboxOption[];
  readonly placeholder: string;
  readonly loading?: boolean;
  readonly maxVisibleOptions?: number;
  readonly searchPlaceholder?: string;
  readonly emptyMessage?: string;
  readonly quickOptions?: readonly ComboboxOption[];
  readonly itemFilterValue?: (option: ComboboxOption) => string;
  readonly contentTestId?: string;
  readonly triggerRole?: 'combobox' | 'button';
  readonly renderOptionLabel?: (option: ComboboxOption) => ReactNode;
};
type SingleSelectProps = BaseProps & {
  readonly multiple?: false;
  readonly value: string;
  readonly onSelect: (option: ComboboxOption) => void;
};
type MultiSelectProps = BaseProps & {
  readonly multiple: true;
  readonly value: string[];
  readonly onSelect: (codes: string[]) => void;
  /** Optional summary shown in the trigger instead of the placeholder
   * (multi-only); selected names are never joined. */
  readonly summary?: string;
};
export type ComboboxProps = SingleSelectProps | MultiSelectProps;
const MOBILE_QUERY = '(max-width: 767px)';
type OptionListProps = Readonly<{
  multiple: boolean;
  options: readonly ComboboxOption[];
  quickOptions?: readonly ComboboxOption[];
  value: string | string[];
  placeholder: string;
  emptyMessage: string;
  listStyle?: CSSProperties;
  listClassName?: string;
  inputHeaderTestId?: string;
  itemFilterValue: (option: ComboboxOption) => string;
  renderOptionLabel?: (option: ComboboxOption) => ReactNode;
  onSelect: (option: ComboboxOption) => void;
  onPick: () => void;
}>;
function OptionList(props: OptionListProps) {
  const { multiple, options, quickOptions, value, itemFilterValue } = props;
  const quickCodes = useMemo(
    () => new Set((quickOptions ?? []).map(option => option.code)),
    [quickOptions]
  );
  const filter = (itemValue: string, search: string): number => {
    if (search !== '') {
      return itemValue.toLowerCase().includes(search.toLowerCase()) ? 1 : 0;
    }
    if (quickCodes.size === 0) return 1;
    const option = options.find(
      candidate => itemFilterValue(candidate).trim() === itemValue.trim()
    );
    return option && quickCodes.has(option.code) ? 1 : 0;
  };
  const isSelected = (code: string): boolean =>
    multiple ? (value as string[]).includes(code) : (value as string) === code;
  const groups = new Map<string, ComboboxOption[]>();
  for (const option of options) {
    const key = option.group ?? '';
    const list = groups.get(key);
    if (list) list.push(option);
    else groups.set(key, [option]);
  }
  const header = props.inputHeaderTestId;
  return (
    <Command filter={filter}>
      <div
        data-testid={header}
        className={cn(
          'shrink-0',
          header !== undefined && 'bg-card sticky top-0 z-10 border-b p-3'
        )}
      >
        <CommandInput
          placeholder={props.placeholder}
          wrapperClassName={
            header === undefined ? undefined : 'rounded-xl border-0 bg-muted'
          }
        />
      </div>
      <CommandList style={props.listStyle} className={props.listClassName}>
        <CommandEmpty>{props.emptyMessage}</CommandEmpty>
        {[...groups].map(([group, groupOptions]) => (
          <CommandGroup key={group || 'ungrouped'} heading={group || undefined}>
            {groupOptions.map(option => (
              <CommandItem
                key={option.code}
                value={itemFilterValue(option)}
                onSelect={() => {
                  props.onSelect(option);
                  props.onPick();
                }}
              >
                {multiple ? (
                  <Checkbox
                    checked={isSelected(option.code)}
                    className='mr-2 h-4 w-4'
                  />
                ) : (
                  <Check
                    className={cn(
                      'mr-2 h-4 w-4',
                      isSelected(option.code) ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                )}
                {props.renderOptionLabel
                  ? props.renderOptionLabel(option)
                  : option.name}
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
    </Command>
  );
}

function resolveTrigger(
  multiple: boolean,
  props: ComboboxProps,
  options: readonly ComboboxOption[]
): { text: string; muted: boolean } {
  if (multiple) {
    const summary = (props as MultiSelectProps).summary;
    return { text: summary ?? props.placeholder, muted: summary === undefined };
  }
  const value = (props as SingleSelectProps).value;
  const selected = options.find(option => option.code === value);
  return { text: selected?.name ?? props.placeholder, muted: !selected };
}

function triggerClass(multiple: boolean): string {
  const height = multiple ? 'h-11' : 'h-[56px]';
  return cn(height, 'w-full justify-between bg-card px-3 text-sm font-normal');
}

function triggerA11yProps(
  role: BaseProps['triggerRole'],
  open: boolean
): { role?: 'combobox'; 'aria-expanded'?: boolean } {
  if (role === 'button') return {};
  return { role: 'combobox', 'aria-expanded': open };
}

function triggerNode(
  loading: boolean | undefined,
  text: string,
  muted: boolean,
  loadingLabel: string
): ReactNode {
  if (loading) {
    return (
      <span className='flex items-center gap-2'>
        <Loader2 className='h-4 w-4 animate-spin' />
        {loadingLabel}
      </span>
    );
  }
  return (
    <span className={cn(muted && 'text-muted-foreground', 'truncate')}>
      {text}
    </span>
  );
}

function applySelection(
  props: ComboboxProps,
  multiple: boolean,
  multiValue: string[],
  option: ComboboxOption
): void {
  if (!multiple) {
    (props as SingleSelectProps).onSelect(option);
    return;
  }
  const next = multiValue.includes(option.code)
    ? multiValue.filter(code => code !== option.code)
    : [...multiValue, option.code];
  (props as MultiSelectProps).onSelect(next);
}

/**
 * Responsive combobox with single and multi-select modes. Desktop uses a
 * Popover + cmdk; mobile uses a bare vaul Drawer with a pinned search input.
 * Single-select closes on pick in both modes; multi-select stays open.
 */
export default function Combobox(props: ComboboxProps) {
  const { multiple = false, options = [], placeholder, loading } = props;
  const t = useTranslations('common');
  const [open, setOpen] = useState(false);
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const host = useAppDrawerHost();

  useEffect(() => {
    if (!isMobile) return;
    if (open) host.suspend();
    else host.resume();
  }, [isMobile, open, host]);
  const listMaxHeight = (props.maxVisibleOptions ?? 5) * 40;
  const singleValue = multiple ? '' : (props as SingleSelectProps).value;
  const multiValue = multiple ? (props as MultiSelectProps).value : [];
  const { text: triggerText, muted: isMuted } = resolveTrigger(
    multiple,
    props,
    options
  );
  const triggerA11y = triggerA11yProps(props.triggerRole, open);
  const listProps = {
    multiple,
    options,
    quickOptions: props.quickOptions,
    itemFilterValue:
      props.itemFilterValue ??
      ((option: ComboboxOption) => option.searchText ?? option.name),
    renderOptionLabel: props.renderOptionLabel,
    value: multiple ? multiValue : singleValue,
    placeholder: props.searchPlaceholder ?? placeholder,
    emptyMessage: props.emptyMessage ?? t('no_results_found'),
    onSelect: (option: ComboboxOption) => {
      applySelection(props, multiple, multiValue, option);
    },
    onPick: () => {
      if (!multiple) setOpen(false);
    }
  };
  const triggerContent = triggerNode(
    loading,
    triggerText,
    isMuted,
    t('loading')
  );
  const trigger = (
    <Button
      type='button'
      variant='outline'
      {...triggerA11y}
      disabled={loading}
      onClick={isMobile ? () => setOpen(true) : undefined}
      className={triggerClass(multiple)}
    >
      {triggerContent}
      <ChevronDown className='ml-2 h-4 w-4 shrink-0 opacity-50' />
    </Button>
  );

  if (isMobile) {
    return (
      <div>
        {trigger}
        <Drawer open={open} onOpenChange={setOpen}>
          <DrawerContent className='min-h-[40dvh]'>
            <OptionList
              {...listProps}
              listClassName='max-h-[55dvh] overflow-y-auto'
              inputHeaderTestId='combobox-sheet-input-header'
            />
          </DrawerContent>
        </Drawer>
      </div>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        data-testid={props.contentTestId}
        className='w-[var(--radix-popover-trigger-width)] overflow-hidden p-0'
      >
        <OptionList {...listProps} listStyle={{ maxHeight: listMaxHeight }} />
      </PopoverContent>
    </Popover>
  );
}
