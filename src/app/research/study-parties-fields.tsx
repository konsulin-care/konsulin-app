'use client';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useDebounce } from '@/hooks/useDebounce';
import { useTranslations } from '@/i18n';
import { getAPI } from '@/services/api';
import {
  searchOrganizations,
  searchResearchers
} from '@/services/api/party-search';
import type { ResearcherRole } from '@/services/api/researcher-roles';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { Control } from 'react-hook-form';
import { Controller } from 'react-hook-form';
import type { StudyPartiesFormValues } from './study-parties-schema';

/** Minimum trimmed query length before a party search is issued. */
const MIN_QUERY_LENGTH = 2;

/** Search results stay fresh for five minutes. */
const SEARCH_STALE_TIME = 5 * 60_000;

/** Debounce delay for a party search input, in milliseconds. */
const SEARCH_DEBOUNCE_MS = 300;

/** A selectable party reduced to its bare id and display name. */
interface PartyOption {
  /** Bare resource id, written to the form and never a name. */
  readonly id: string;
  /** Display name used for the result row and the chip label. */
  readonly name: string;
}

/** Props of the internal searchable party picker. */
interface PartyPickerProps {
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

/** Props of the internal removable chip list. */
interface PartyChipsProps {
  /** Accessible name of the chip list. */
  readonly label: string;
  /** Selected bare ids. */
  readonly ids: readonly string[];
  /** Known display names by id; unknown ids fall back to the raw id. */
  readonly names: Readonly<Record<string, string>>;
  /** Called with the id of the removed chip. */
  readonly onRemove: (id: string) => void;
}

/** Props of the study parties field group. */
interface StudyPartiesFieldsProps {
  /** react-hook-form control bound to {@link StudyPartiesFormValues}. */
  readonly control: Control<StudyPartiesFormValues>;
  /** Researcher roles the caller may pick as principal investigator. */
  readonly researcherRoles: ResearcherRole[];
  /** Disables the principal investigator select; the backend pins it. */
  readonly piLocked?: boolean;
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
function PartyPicker({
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

/**
 * Removable chips of the currently selected parties.
 *
 * Renders nothing while no id is selected.
 *
 * @param props - chip list label, selected ids, known names and remove handler
 * @returns the chip list, or null when nothing is selected
 */
function PartyChips({
  label,
  ids,
  names,
  onRemove
}: Readonly<PartyChipsProps>) {
  const t = useTranslations('research');
  if (ids.length === 0) return null;

  return (
    <ul aria-label={label} className='flex flex-wrap gap-2'>
      {ids.map(id => {
        const name = names[id] ?? id;
        return (
          <li
            key={id}
            className='bg-muted flex items-center gap-2 rounded-full px-3 py-1 text-sm'
          >
            <span>{name}</span>
            <button
              type='button'
              aria-label={`${t('parties.remove')} ${name}`}
              className='text-muted-foreground hover:text-foreground'
              onClick={() => onRemove(id)}
            >
              ×
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Study parties fields: principal investigator, contact email, sponsor and
 * collaborating researchers and organizations.
 *
 * Only bare ids are written to the form. Names shown in chips come from the
 * search results seen in this session, never from stored values.
 *
 * @param props - react-hook-form control, the caller's researcher roles and
 * the principal investigator lock flag
 * @returns the study parties field group
 */
export function StudyPartiesFields({
  control,
  researcherRoles,
  piLocked = false
}: Readonly<StudyPartiesFieldsProps>) {
  const t = useTranslations('research');
  const [names, setNames] = useState<Record<string, string>>({});

  /** Remember the display name of a picked option for its chip. */
  const rememberName = (option: PartyOption) => {
    setNames(previous =>
      previous[option.id] === option.name
        ? previous
        : { ...previous, [option.id]: option.name }
    );
  };

  /** Search organizations through the backend proxy. */
  const searchOrganizationOptions = async (
    query: string
  ): Promise<PartyOption[]> => {
    const API = await getAPI();
    const results = await searchOrganizations(API, query);
    return results.map(result => ({ id: result.id, name: result.name }));
  };

  /** Search researcher roles through the backend proxy. */
  const searchResearcherOptions = async (
    query: string
  ): Promise<PartyOption[]> => {
    const API = await getAPI();
    const results = await searchResearchers(API, query);
    return results.map(result => ({ id: result.roleId, name: result.name }));
  };

  /** Append an id to a selection, ignoring duplicates. */
  const appendId = (ids: readonly string[], id: string): string[] =>
    ids.includes(id) ? [...ids] : [...ids, id];

  return (
    <div className='space-y-6'>
      <Controller
        control={control}
        name='principalInvestigatorRoleId'
        render={({ field }) => (
          <div className='space-y-2'>
            <Label htmlFor='parties-principal-investigator'>
              {t('parties.principal_investigator')}
            </Label>
            <select
              id='parties-principal-investigator'
              className='border-border bg-card text-foreground block min-h-9 w-full rounded-lg border px-3 py-2 text-sm'
              value={field.value ?? ''}
              disabled={piLocked}
              onBlur={field.onBlur}
              onChange={event => field.onChange(event.target.value)}
            >
              <option value='' disabled>
                {t('parties.none_selected')}
              </option>
              {researcherRoles.map(role => (
                <option key={role.id} value={role.id}>
                  {t('parties.principal_investigator_option', { id: role.id })}
                </option>
              ))}
            </select>
            {piLocked && (
              <p className='text-muted-foreground text-sm'>
                {t('parties.principal_investigator_locked')}
              </p>
            )}
          </div>
        )}
      />
      <Controller
        control={control}
        name='contactEmail'
        render={({ field }) => (
          <div className='space-y-2'>
            <Label htmlFor='parties-contact-email'>
              {t('parties.contact_email')}
            </Label>
            <Input
              id='parties-contact-email'
              type='email'
              value={field.value ?? ''}
              placeholder={t('parties.contact_email_placeholder')}
              className='text-foreground'
              onBlur={field.onBlur}
              onChange={event => field.onChange(event.target.value)}
            />
          </div>
        )}
      />
      <Controller
        control={control}
        name='sponsorOrganizationId'
        render={({ field }) => (
          <PartyPicker
            id='parties-sponsor'
            label={t('parties.sponsor')}
            searchPlaceholder={t('parties.search_placeholder')}
            emptyMessage={t('parties.no_results')}
            search={searchOrganizationOptions}
            onPick={option => {
              rememberName(option);
              field.onChange(option.id);
            }}
          />
        )}
      />
      <Controller
        control={control}
        name='collaboratorRoleIds'
        render={({ field }) => {
          const ids = field.value ?? [];
          return (
            <div className='space-y-2'>
              <PartyPicker
                id='parties-collaborator-researchers'
                label={t('parties.collaborating_researchers')}
                searchPlaceholder={t('parties.search_placeholder')}
                emptyMessage={t('parties.no_results')}
                search={searchResearcherOptions}
                onPick={option => {
                  rememberName(option);
                  field.onChange(appendId(ids, option.id));
                }}
              />
              <PartyChips
                label={t('parties.collaborating_researchers')}
                ids={ids}
                names={names}
                onRemove={id =>
                  field.onChange(ids.filter(value => value !== id))
                }
              />
            </div>
          );
        }}
      />
      <Controller
        control={control}
        name='collaboratorOrganizationIds'
        render={({ field }) => {
          const ids = field.value ?? [];
          return (
            <div className='space-y-2'>
              <PartyPicker
                id='parties-collaborator-organizations'
                label={t('parties.collaborating_organizations')}
                searchPlaceholder={t('parties.search_placeholder')}
                emptyMessage={t('parties.no_results')}
                search={searchOrganizationOptions}
                onPick={option => {
                  rememberName(option);
                  field.onChange(appendId(ids, option.id));
                }}
              />
              <PartyChips
                label={t('parties.collaborating_organizations')}
                ids={ids}
                names={names}
                onRemove={id =>
                  field.onChange(ids.filter(value => value !== id))
                }
              />
            </div>
          );
        }}
      />
    </div>
  );
}
