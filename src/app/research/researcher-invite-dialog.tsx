'use client';

import AppDrawerDialog from '@/components/ui/app-drawer-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useTranslations } from '@/i18n';
import { getAPI } from '@/services/api';
import {
  registerResearcher,
  type ResearcherInviteResult
} from '@/services/api/researcher-directory';
import { useEffect, useState, type ReactNode } from 'react';
import OrganizationCombobox from './organization-combobox';
import type { OrganizationOption } from './organization-options';
import { toInviteOrganization } from './researcher-invite-payload';

/** Props of the researcher invite dialog. */
export interface ResearcherInviteDialogProps {
  /** Whether the surface is visible. */
  readonly open: boolean;
  /** Email being invited, shown read-only. */
  readonly email: string;
  /** Called when the surface is dismissed. */
  readonly onClose: () => void;
  /** Called with the backend result after a successful invite. */
  readonly onInvited: (result: ResearcherInviteResult) => void;
}

/** Input ids used for label association. */
const FIELD_IDS = {
  email: 'researcher-invite-email',
  name: 'researcher-invite-name',
  affiliations: 'researcher-invite-affiliations'
} as const;

/**
 * Dialog to invite a new researcher: read-only email, optional name and
 * optional affiliations.
 *
 * With no affiliation picked the backend falls back to the Konsulin default
 * organization, which the muted hint states. A failed request keeps the dialog
 * open and shows an inline alert.
 *
 * @param props - open flag, invitee email, close and invited handlers
 * @returns The invite dialog surface.
 */
export default function ResearcherInviteDialog({
  open,
  email,
  onClose,
  onInvited
}: Readonly<ResearcherInviteDialogProps>): ReactNode {
  const t = useTranslations('research');
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<OrganizationOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName('');
    setPicked([]);
    setError(null);
    setSubmitting(false);
  }, [open]);

  /** Add a picked affiliation, keeping one entry per option id. */
  const handlePick = (option: OrganizationOption): void => {
    setPicked(previous => [
      ...previous.filter(item => item.id !== option.id),
      option
    ]);
  };

  /** Remove one picked affiliation by id. */
  const handleRemove = (id: string): void => {
    setPicked(previous => previous.filter(item => item.id !== id));
  };

  /** Post the invite and hand the result back to the caller. */
  const handleSubmit = async (): Promise<void> => {
    setSubmitting(true);
    setError(null);
    const trimmedName = name.trim();
    try {
      const API = await getAPI();
      const result = await registerResearcher(API, {
        email,
        ...(trimmedName === '' ? {} : { name: trimmedName }),
        organizations: picked.map(option => toInviteOrganization(option))
      });
      onInvited(result);
    } catch {
      setError(t('parties.invite_researcher.failed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppDrawerDialog
      open={open}
      onClose={onClose}
      title={t('parties.invite_researcher.title')}
      description={t('parties.invite_researcher.description')}
      ctaLabel={t('parties.invite_researcher.submit')}
      onCtaClick={handleSubmit}
      ctaLoading={submitting}
    >
      <div className='space-y-4 py-4'>
        <div className='space-y-2'>
          <Label htmlFor={FIELD_IDS.email}>
            {t('parties.invite_researcher.email')}
          </Label>
          <Input id={FIELD_IDS.email} type='email' value={email} readOnly />
        </div>

        <div className='space-y-2'>
          <div className='flex items-center justify-between'>
            <Label htmlFor={FIELD_IDS.name}>
              {t('parties.invite_researcher.name')}
            </Label>
            <span className='text-muted-foreground text-xs'>
              {t('metadata.optional')}
            </span>
          </div>
          <Input
            id={FIELD_IDS.name}
            value={name}
            onChange={event => setName(event.target.value)}
          />
        </div>

        <div className='space-y-2'>
          <Label htmlFor={FIELD_IDS.affiliations}>
            {t('parties.invite_researcher.affiliations')}
          </Label>
          <OrganizationCombobox
            id={FIELD_IDS.affiliations}
            label={t('parties.invite_researcher.affiliations')}
            multiple
            selected={picked}
            onPick={handlePick}
            onRemove={handleRemove}
          />
        </div>

        {picked.length === 0 && (
          <p className='text-muted-foreground text-sm'>
            {t('parties.invite_researcher.default_affiliation_hint')}
          </p>
        )}

        {error !== null && (
          <p role='alert' className='text-destructive text-sm'>
            {error}
          </p>
        )}
      </div>
    </AppDrawerDialog>
  );
}
