'use client';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useDebounce } from '@/hooks/useDebounce';
import { useTranslations } from '@/i18n';
import { getAPI } from '@/services/api';
import type { OrganizationSearchResult } from '@/services/api/party-search';
import {
  findOrganizationsByRorIds,
  searchOrganizations
} from '@/services/api/party-search';
import { searchRor } from '@/services/api/ror-search';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import OrganizationAddDialog from './organization-add-dialog';
import type { OrganizationOption } from './organization-options';
import { mergeOrganizationOptions } from './organization-options';
import type { PendingOrganization } from './pending-organization';

/** Minimum trimmed query length before either search is issued. */
const MIN_QUERY_LENGTH = 3;

/** Debounce delay for the search input, in milliseconds. */
const SEARCH_DEBOUNCE_MS = 300;

/** Search results stay fresh for five minutes. */
const SEARCH_STALE_TIME = 5 * 60_000;

/** Props of the organization picker. */
export interface OrganizationPickerProps {
  /** Input id, also used as the label target and query key prefix. */
  readonly id: string;
  /** Field label rendered above the search input. */
  readonly label: string;
  /** Optional helper text linked through aria-describedby. */
  readonly hint?: string;
  /** Called with the picked option, stored or pending. */
  readonly onPick: (option: OrganizationOption) => void;
}

/**
 * One result row: display name plus a muted secondary location line.
 *
 * @param props - the option to render and the pick handler
 * @returns a full-width button row.
 */
function OptionRow({
  option,
  onPick
}: Readonly<{
  option: OrganizationOption;
  onPick: (option: OrganizationOption) => void;
}>) {
  return (
    <li>
      <button
        type='button'
        className='hover:bg-muted flex min-h-11 w-full flex-col items-start rounded-md px-2 py-1 text-start text-sm'
        onClick={() => onPick(option)}
      >
        <span>{option.name}</span>
        {option.location !== undefined && (
          <span className='text-muted-foreground text-xs'>
            {option.location}
          </span>
        )}
      </button>
    </li>
  );
}

/**
 * Search organization picker used for sponsor and collaborating
 * organizations.
 *
 * One search box queries the public ROR registry and the stored FHIR
 * Organizations in parallel, then resolves the returned ROR ids to stored
 * Organizations in one lookup. Both sources are merged into a single list.
 * Picking a ROR-only organization emits a pending option; the last row opens
 * the add dialog for an organization that exists in neither source.
 *
 * @param props - input id, label, optional hint and the pick handler
 * @returns the search field, its result rows and the add dialog
 */
export default function OrganizationPicker({
  id,
  label,
  hint,
  onPick
}: Readonly<OrganizationPickerProps>) {
  const t = useTranslations('research');
  const [query, setQuery] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const trimmedQuery = useDebounce(query, SEARCH_DEBOUNCE_MS).trim();
  const enabled = trimmedQuery.length >= MIN_QUERY_LENGTH;

  const rorQuery = useQuery({
    queryKey: ['organization-picker-ror', trimmedQuery],
    enabled,
    staleTime: SEARCH_STALE_TIME,
    queryFn: () => searchRor(trimmedQuery)
  });

  const localQuery = useQuery({
    queryKey: ['organization-picker-local', trimmedQuery],
    enabled,
    staleTime: SEARCH_STALE_TIME,
    queryFn: async () => {
      const API = await getAPI();
      return searchOrganizations(API, trimmedQuery);
    }
  });

  const rorIds = useMemo(
    () => (rorQuery.data ?? []).map(entry => entry.rorId),
    [rorQuery.data]
  );

  const storedQuery = useQuery({
    queryKey: ['organization-picker-stored', rorIds.join(',')],
    enabled: rorIds.length > 0,
    staleTime: SEARCH_STALE_TIME,
    queryFn: async () => {
      const API = await getAPI();
      return findOrganizationsByRorIds(API, rorIds);
    }
  });

  const options = useMemo(
    () =>
      mergeOrganizationOptions(
        localQuery.data ?? [],
        rorQuery.data ?? [],
        storedQuery.data ?? new Map<string, OrganizationSearchResult>()
      ),
    [localQuery.data, rorQuery.data, storedQuery.data]
  );

  const rorUnavailable = rorQuery.isError;
  const settled = enabled && !rorQuery.isFetching && !localQuery.isFetching;
  const addLabel = t('parties.org_picker.add_new', { query: trimmedQuery });

  /** Close the dialog and emit the added organization as a pending option. */
  const handleAdd = (organization: PendingOrganization) => {
    setAddOpen(false);
    onPick({
      id: organization.key,
      name: organization.name,
      pending: organization
    });
  };

  return (
    <div className='space-y-2'>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        value={query}
        placeholder={t('parties.search_placeholder')}
        aria-describedby={hint === undefined ? undefined : `${id}-hint`}
        onChange={event => setQuery(event.target.value)}
      />
      {hint !== undefined && (
        <p id={`${id}-hint`} className='text-muted-foreground text-xs'>
          {hint}
        </p>
      )}

      {rorUnavailable && (
        <p role='status' className='text-muted-foreground text-xs'>
          {t('parties.org_picker.ror_unavailable')}
        </p>
      )}

      {settled && options.length === 0 && !rorUnavailable && (
        <p className='text-muted-foreground text-sm'>
          {t('parties.org_picker.no_results')}
        </p>
      )}

      {options.length > 0 && (
        <ul className='space-y-1'>
          {options.map(option => (
            <OptionRow key={option.id} option={option} onPick={onPick} />
          ))}
        </ul>
      )}

      {settled && (
        <button
          type='button'
          className='hover:bg-muted min-h-11 w-full rounded-md px-2 text-start text-sm'
          onClick={() => setAddOpen(true)}
        >
          {addLabel}
        </button>
      )}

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
