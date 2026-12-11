'use client';

import AppDrawerDialog from '@/components/ui/app-drawer-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useTranslations } from '@/i18n';
import { useEffect, useState } from 'react';
import type { PendingOrganization } from './pending-organization';
import { newPendingKey } from './pending-organization';

/** Props of the small "add an organization" dialog. */
interface OrganizationAddDialogProps {
  /** Whether the surface is visible. */
  readonly open: boolean;
  /** Name prefilled from the picker query. */
  readonly initialName: string;
  /** Names already listed, used for a non-blocking duplicate warning. */
  readonly existingNames: readonly string[];
  /** Called with the pending organization on save. */
  readonly onAdd: (organization: PendingOrganization) => void;
  /** Called when the surface is dismissed. */
  readonly onClose: () => void;
}

/** Input ids used for label association and error wiring. */
const FIELD_IDS = {
  name: 'organization-add-name',
  country: 'organization-add-country',
  website: 'organization-add-website',
  nameError: 'organization-add-name-error'
} as const;

/** Trimmed comparison key for a name, case-insensitive. */
function nameKey(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Small dialog for adding an organization that is not in ROR or FHIR yet.
 *
 * The name is required; country and website are optional. A name that matches
 * an already listed organization only raises a warning, never blocks saving.
 * Saving emits a {@link PendingOrganization} carrying a fresh `new:` key.
 *
 * @param props - open flag, prefilled name, existing names and handlers
 * @returns The drawer/dialog surface with the three fields.
 */
export default function OrganizationAddDialog({
  open,
  initialName,
  existingNames,
  onAdd,
  onClose
}: Readonly<OrganizationAddDialogProps>) {
  const t = useTranslations('research');
  const [name, setName] = useState(initialName);
  const [country, setCountry] = useState('');
  const [website, setWebsite] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(initialName);
    setCountry('');
    setWebsite('');
    setError(null);
  }, [open, initialName]);

  const trimmedName = name.trim();
  const hasDuplicate =
    trimmedName.length > 0 &&
    existingNames.some(existing => nameKey(existing) === nameKey(trimmedName));

  /** Validates the name and emits the pending organization. */
  const handleSave = () => {
    if (trimmedName === '') {
      setError(t('parties.add_org.name_required'));
      return;
    }
    setError(null);
    const organization: PendingOrganization = {
      key: newPendingKey(),
      name: trimmedName
    };
    const trimmedCountry = country.trim();
    const trimmedWebsite = website.trim();
    if (trimmedCountry !== '') organization.country = trimmedCountry;
    if (trimmedWebsite !== '') organization.website = trimmedWebsite;
    onAdd(organization);
  };

  return (
    <AppDrawerDialog
      open={open}
      onClose={onClose}
      title={t('parties.add_org.title')}
      description={t('parties.add_org.description')}
      ctaLabel={t('parties.add_org.save')}
      onCtaClick={handleSave}
    >
      <div className='space-y-4 py-4'>
        <div className='space-y-2'>
          <Label htmlFor={FIELD_IDS.name}>{t('parties.add_org.name')}</Label>
          <Input
            id={FIELD_IDS.name}
            value={name}
            required
            aria-invalid={error !== null}
            aria-describedby={error === null ? undefined : FIELD_IDS.nameError}
            onChange={event => {
              setName(event.target.value);
              setError(null);
            }}
          />
          {error !== null && (
            <p
              id={FIELD_IDS.nameError}
              role='alert'
              className='text-destructive text-sm'
            >
              {error}
            </p>
          )}
          {hasDuplicate && (
            <p role='status' className='text-muted-foreground text-sm'>
              {t('parties.add_org.duplicate_warning', { name: trimmedName })}
            </p>
          )}
        </div>

        <div className='space-y-2'>
          <div className='flex items-center justify-between'>
            <Label htmlFor={FIELD_IDS.country}>
              {t('parties.add_org.country')}
            </Label>
            <span className='text-muted-foreground text-xs'>
              {t('parties.add_org.optional')}
            </span>
          </div>
          <Input
            id={FIELD_IDS.country}
            value={country}
            onChange={event => setCountry(event.target.value)}
          />
        </div>

        <div className='space-y-2'>
          <div className='flex items-center justify-between'>
            <Label htmlFor={FIELD_IDS.website}>
              {t('parties.add_org.website')}
            </Label>
            <span className='text-muted-foreground text-xs'>
              {t('parties.add_org.optional')}
            </span>
          </div>
          <Input
            id={FIELD_IDS.website}
            type='url'
            value={website}
            placeholder={t('parties.add_org.website_placeholder')}
            onChange={event => setWebsite(event.target.value)}
          />
        </div>
      </div>
    </AppDrawerDialog>
  );
}
