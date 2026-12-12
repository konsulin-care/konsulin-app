'use client';

import AsyncCombobox, {
  type AsyncComboboxOption
} from '@/components/shared/async-combobox';
import { useTranslations } from '@/i18n';
import { Plus } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import OrganizationAddDialog from './organization-add-dialog';
import type { OrganizationOption } from './organization-options';
import type { PendingOrganization } from './pending-organization';
import { useOrganizationSearch } from './use-organization-search';

/** Search results shown below the current selection. */
const MAX_RESULTS = 10;

/** Props of the organization combobox. */
export interface OrganizationComboboxProps {
  /** Field id, forwarded to the combobox trigger. */
  readonly id: string;
  /** Field label, also the accessible name of the trigger. */
  readonly label: string;
  /** Optional muted helper line rendered under the label. */
  readonly hint?: string;
  /** Single-select sponsor mode (default) or multi-select collaborators. */
  readonly multiple?: boolean;
  /** Current picks, rendered as pills inside the field. */
  readonly selected: readonly OrganizationOption[];
  /** Called with the picked option, stored or pending. */
  readonly onPick: (option: OrganizationOption) => void;
  /** Called with the option id to unpick. */
  readonly onRemove: (id: string) => void;
}

/**
 * Reduce a picker option to the shared combobox row shape.
 *
 * @param option - The organization option to map.
 * @returns The combobox option with the location as its description line.
 */
function toComboboxOption(option: OrganizationOption): AsyncComboboxOption {
  return {
    id: option.id,
    label: option.name,
    ...(option.location === undefined ? {} : { description: option.location })
  };
}

/**
 * Organization search combobox used for the sponsor and collaborating
 * organizations of a study.
 *
 * Searches the ROR registry and stored FHIR Organizations through
 * {@link useOrganizationSearch}. The current picks sit pinned at the top of the
 * list, followed by at most ten results. The footer adds the typed query as a
 * brand new organization through the add dialog; picking it emits a pending
 * option.
 *
 * @param props - field id, label, optional hint, mode, current picks and the pick/remove handlers
 * @returns The combobox field with its search list and add dialog.
 */
export default function OrganizationCombobox({
  id,
  label,
  hint,
  multiple = false,
  selected,
  onPick,
  onRemove
}: Readonly<OrganizationComboboxProps>): ReactNode {
  const t = useTranslations('research');
  const [query, setQuery] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const { options, rorUnavailable, settled, trimmedQuery } =
    useOrganizationSearch(query);

  const comboboxOptions = useMemo(
    () => options.map(option => toComboboxOption(option)),
    [options]
  );
  const selectedOptions = useMemo(
    () => selected.map(option => toComboboxOption(option)),
    [selected]
  );

  /** Resolve the picked row back to the option it came from. */
  const handleSelect = (picked: AsyncComboboxOption): void => {
    const option = options.find(candidate => candidate.id === picked.id);
    if (option !== undefined) onPick(option);
  };

  /** Close the dialog and emit the added organization as a pending option. */
  const handleAdd = (organization: PendingOrganization): void => {
    setAddOpen(false);
    setQuery('');
    onPick({
      id: organization.key,
      name: organization.name,
      pending: organization
    });
  };

  const status: ReactNode = rorUnavailable ? (
    <p role='status' className='text-muted-foreground px-2 py-1 text-xs'>
      {t('parties.org_picker.ror_unavailable')}
    </p>
  ) : undefined;

  const footer: ReactNode = settled ? (
    <div className='border-t p-1'>
      <button
        type='button'
        className='hover:bg-muted flex min-h-11 w-full items-center gap-2 rounded-md px-2 text-start text-sm'
        onClick={() => setAddOpen(true)}
      >
        <Plus aria-hidden='true' className='h-4 w-4 shrink-0' />
        {t('parties.org_picker.add_new', { query: trimmedQuery })}
      </button>
    </div>
  ) : undefined;

  return (
    <div className='space-y-2'>
      <AsyncCombobox
        id={id}
        label={label}
        hint={hint}
        placeholder={t('parties.search_placeholder')}
        multiple={multiple}
        selected={selectedOptions}
        options={comboboxOptions}
        query={query}
        onQueryChange={setQuery}
        onSelect={handleSelect}
        onRemove={onRemove}
        loading={!settled}
        maxResults={MAX_RESULTS}
        emptyMessage={rorUnavailable ? '' : t('parties.org_picker.no_results')}
        status={status}
        footer={footer}
      />

      <OrganizationAddDialog
        open={addOpen}
        initialName={trimmedQuery}
        existingNames={options.map(option => option.name)}
        onAdd={handleAdd}
        onClose={() => setAddOpen(false)}
      />
    </div>
  );
}
