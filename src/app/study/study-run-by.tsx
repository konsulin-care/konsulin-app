'use client';

import type { ReactNode } from 'react';
import { useState } from 'react';

import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useTranslations } from '@/i18n';
import { cn } from '@/lib/utils';
import { Check, Copy, Mail } from 'lucide-react';

/** Ethics review status of a study. */
export type EthicsCode = 'applying' | 'approved' | 'exempt';

/** Visual tone of the ethics badge. */
type EthicsTone = 'warning' | 'success' | 'neutral';

export interface StudyRunByProps {
  group?: string;
  lead?: string;
  collaborators: string[];
  /** Collaborating organizations, rendered before the collaborating people. */
  organizationCollaborators?: string[];
  ethics: EthicsCode | 'not-stated';
  ethicsReference?: string;
  contactEmail?: string;
  goal?: ReactNode;
}

const TONE_CLASSES: Record<EthicsTone, string> = {
  warning: 'border-warning-deep/30 bg-warning-tint text-warning-deep',
  success: 'border-turquoise-deep/40 bg-accent text-charcoal-700',
  neutral: 'border-border bg-muted text-charcoal-700'
};

/**
 * Maps an ethics code to its badge tone.
 * @param ethics - ethics code, or not-stated
 * @returns the tone used for the badge
 */
function ethicsTone(ethics: StudyRunByProps['ethics']): EthicsTone {
  if (ethics === 'applying') return 'warning';
  if (ethics === 'approved') return 'success';
  return 'neutral';
}

/**
 * Builds up to two initials from a display name.
 * @param name - display name of a lead or collaborator
 * @returns one or two uppercase initials, or an empty string
 */
function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  const first = parts[0][0] ?? '';
  const last = parts.at(-1)?.[0] ?? '';
  return `${first}${last}`.toUpperCase();
}

/**
 * Renders one person row with an initials avatar next to the name.
 * @param props - display name and optional role label
 * @returns the person row
 */
function PersonRow({
  name,
  label
}: Readonly<{ name: string; label?: string }>) {
  return (
    <li className='flex items-center gap-3'>
      <Avatar data-testid='run-by-avatar' className='h-8 w-8'>
        <AvatarFallback className='text-xs font-semibold'>
          {initialsOf(name)}
        </AvatarFallback>
      </Avatar>
      <span className='flex min-w-0 flex-col'>
        <span className='text-sm font-medium [overflow-wrap:anywhere]'>
          {name}
        </span>
        {label ? (
          <span className='text-muted-foreground text-xs'>{label}</span>
        ) : null}
      </span>
    </li>
  );
}

/**
 * Renders the contact button, the email and the copy control for one email.
 * @param props - contact email to render and copy
 * @returns the contact block
 */
function ContactBlock({ email }: Readonly<{ email: string }>) {
  const t = useTranslations('research');
  const [copied, setCopied] = useState(false);

  /** Copies the contact email and confirms it for two seconds. */
  const copyEmail = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access denied: leave the button in its idle state.
    }
  };

  return (
    <div className='flex flex-col gap-2'>
      <Button asChild variant='outline' className='w-full'>
        <a href={`mailto:${email}`}>
          <Mail aria-hidden='true' className='mr-2 h-4 w-4' />
          {t('side_facts.contact_button')}
        </a>
      </Button>
      <div className='flex items-center gap-2'>
        <a
          href={`mailto:${email}`}
          className='text-muted-foreground min-w-0 flex-1 text-xs [overflow-wrap:anywhere] underline underline-offset-2'
        >
          {email}
        </a>
        <Button
          type='button'
          variant='ghost'
          size='icon'
          aria-label={t('side_facts.copy_email')}
          onClick={() => {
            void copyEmail();
          }}
        >
          {copied ? (
            <Check aria-hidden='true' className='h-4 w-4' />
          ) : (
            <Copy aria-hidden='true' className='h-4 w-4' />
          )}
        </Button>
      </div>
      <span
        role='status'
        aria-live='polite'
        className='sr-only'
        data-testid='copy-email-status'
      >
        {copied ? t('side_facts.email_copied') : ''}
      </span>
    </div>
  );
}

/**
 * Presents who runs a study: research group, lead, organization and researcher
 * collaborators, ethics status with optional reference and contact email.
 * @param props - run-by facts and an optional goal slot
 * @returns the run-by card
 */
export function StudyRunBy({
  group,
  lead,
  collaborators,
  organizationCollaborators = [],
  ethics,
  ethicsReference,
  contactEmail,
  goal
}: Readonly<StudyRunByProps>) {
  const t = useTranslations('research');
  const ethicsLabel = t(`side_facts.ethics_${ethics.replace('-', '_')}`);
  const ethicsText =
    ethics === 'approved' && ethicsReference
      ? `${ethicsLabel} · ${ethicsReference}`
      : ethicsLabel;
  const tone = ethicsTone(ethics);

  return (
    <Card data-testid='study-run-by' className='flex flex-col gap-4 p-4'>
      {goal}
      <h2 className='text-base font-semibold'>{t('side_facts.heading')}</h2>
      <div className='flex flex-col gap-0.5'>
        <span className='text-muted-foreground text-xs'>
          {t('side_facts.run_by')}
        </span>
        <span className='text-sm font-medium'>
          {group || t('side_facts.run_by_fallback')}
        </span>
      </div>
      <ul className='flex flex-col gap-3'>
        {lead ? <PersonRow name={lead} label={t('side_facts.lead')} /> : null}
        {organizationCollaborators.map(name => (
          <PersonRow
            key={`organization-${name}`}
            name={name}
            label={t('parties.collaborating_organizations')}
          />
        ))}
        {collaborators.map(collaborator => (
          <PersonRow
            key={`researcher-${collaborator}`}
            name={collaborator}
            label={t('study.collaborators')}
          />
        ))}
      </ul>
      <div className='flex flex-col gap-1.5'>
        <span className='text-muted-foreground text-xs'>
          {t('side_facts.ethics')}
        </span>
        <Badge data-tone={tone} className={cn('w-fit', TONE_CLASSES[tone])}>
          {ethicsText}
        </Badge>
      </div>
      {contactEmail ? <ContactBlock email={contactEmail} /> : null}
    </Card>
  );
}
