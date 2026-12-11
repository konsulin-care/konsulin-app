'use client';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useTranslations } from '@/i18n';
import { getAPI } from '@/services/api';
import { searchResearchers } from '@/services/api/party-search';
import type { ResearcherRole } from '@/services/api/researcher-roles';
import { useState } from 'react';
import type { Control } from 'react-hook-form';
import { Controller, useController } from 'react-hook-form';
import OrganizationCombobox from './organization-combobox';
import type { OrganizationOption } from './organization-options';
import PartyChips from './party-chips';
import type { PartyOption } from './party-picker';
import PartyPicker from './party-picker';
import {
  isPendingOrganizationId,
  type PendingOrganization
} from './pending-organization';
import type { StudyPartiesFormValues } from './study-parties-schema';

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
 * Study parties fields: principal investigator, contact email, sponsor and
 * collaborating researchers and organizations.
 *
 * Only bare ids are written to the form. Organizations picked from the ROR
 * registry that are not stored yet are kept as pending organizations until
 * submit. Names shown in chips come from the search results seen in this
 * session, never from stored values.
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
  const showStaticPrincipalInvestigator =
    piLocked || researcherRoles.length === 1;
  const [names, setNames] = useState<Record<string, string>>({});
  const { field: newOrganizationsField } = useController({
    control,
    name: 'newOrganizations'
  });
  const newOrganizations = newOrganizationsField.value ?? [];

  /** Remember the display name of a picked option for its chip. */
  const rememberName = (option: PartyOption | OrganizationOption) => {
    setNames(previous =>
      previous[option.id] === option.name
        ? previous
        : { ...previous, [option.id]: option.name }
    );
  };

  /** Append a pending organization, ignoring an already stored key. */
  const addPendingOrganization = (pending: PendingOrganization) => {
    if (newOrganizations.some(entry => entry.key === pending.key)) return;
    newOrganizationsField.onChange([
      ...newOrganizations,
      { ...pending } satisfies PendingOrganization
    ]);
  };

  /** Drop a pending organization when its chip is removed. */
  const removePendingOrganization = (id: string) => {
    if (!isPendingOrganizationId(id)) return;
    newOrganizationsField.onChange(
      newOrganizations.filter(entry => entry.key !== id)
    );
  };

  /** Remember an organization name and keep its pending data when needed. */
  const handleOrganizationPick = (
    option: OrganizationOption,
    setId: (id: string) => void
  ) => {
    rememberName(option);
    setId(option.id);
    if (option.pending) addPendingOrganization(option.pending);
  };

  /** Build the combobox selection from bare ids, falling back to the raw id. */
  const toSelectedOptions = (ids: readonly string[]): OrganizationOption[] =>
    ids.map(id => ({ id, name: names[id] ?? id }));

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
        render={({ field }) =>
          showStaticPrincipalInvestigator ? (
            <div className='space-y-2'>
              <p className='text-foreground text-sm font-medium'>
                {t('parties.principal_investigator')}
              </p>
              <p className='text-foreground text-sm'>
                {t('parties.principal_investigator_you')}
              </p>
              <p className='text-muted-foreground text-xs'>
                {t('parties.principal_investigator_locked')}
              </p>
            </div>
          ) : (
            <div className='space-y-2'>
              <Label htmlFor='parties-principal-investigator'>
                {t('parties.principal_investigator')}
              </Label>
              <select
                id='parties-principal-investigator'
                className='border-border bg-card text-foreground block min-h-9 w-full rounded-lg border px-3 py-2 text-sm'
                value={field.value ?? ''}
                onBlur={field.onBlur}
                onChange={event => field.onChange(event.target.value)}
              >
                <option value='' disabled>
                  {t('parties.none_selected')}
                </option>
                {researcherRoles.map(role => (
                  <option key={role.id} value={role.id}>
                    {t('parties.principal_investigator_option', {
                      id: role.id
                    })}
                  </option>
                ))}
              </select>
            </div>
          )
        }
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
        render={({ field }) => {
          const selected = field.value ? toSelectedOptions([field.value]) : [];
          return (
            <div className='space-y-2'>
              <OrganizationCombobox
                id='parties-sponsor'
                label={t('parties.sponsor')}
                selected={selected}
                onPick={option =>
                  handleOrganizationPick(option, field.onChange)
                }
                onRemove={id => {
                  field.onChange();
                  removePendingOrganization(id);
                }}
              />
            </div>
          );
        }}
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
              <OrganizationCombobox
                id='parties-collaborator-organizations'
                label={t('parties.collaborating_organizations')}
                multiple
                selected={toSelectedOptions(ids)}
                onPick={option =>
                  handleOrganizationPick(option, id =>
                    field.onChange(appendId(ids, id))
                  )
                }
                onRemove={id => {
                  field.onChange(ids.filter(value => value !== id));
                  removePendingOrganization(id);
                }}
              />
            </div>
          );
        }}
      />
    </div>
  );
}
