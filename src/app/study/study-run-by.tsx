import type { ReactNode } from 'react';

import { useTranslations } from '@/i18n';

/** Ethics review status of a study. */
export type EthicsCode = 'applying' | 'approved' | 'exempt';

export interface StudyRunByProps {
  group?: string;
  lead?: string;
  collaborators: string[];
  ethics: EthicsCode | 'not-stated';
  ethicsReference?: string;
  contactEmail?: string;
  goal?: ReactNode;
}

/**
 * Renders one label and value row of the run-by facts.
 * @param props - label and value node
 * @returns the fact row
 */
function Fact({
  label,
  children
}: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div className='border-border border-b py-2'>
      <dt className='text-muted-foreground text-sm'>{label}</dt>
      <dd className='text-sm font-medium'>{children}</dd>
    </div>
  );
}

/**
 * Presents who runs a study: research group, lead, collaborators, ethics
 * status with optional reference, contact email and the platform line.
 * @param props - run-by facts and an optional goal slot
 * @returns the run-by block
 */
export function StudyRunBy({
  group,
  lead,
  collaborators,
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
  return (
    <aside className='flex flex-col gap-2'>
      {goal}
      <h2 className='text-base font-semibold'>{t('side_facts.heading')}</h2>
      <dl>
        <Fact label={t('side_facts.run_by')}>
          {group || t('side_facts.run_by_fallback')}
        </Fact>
        {lead ? <Fact label={t('side_facts.lead')}>{lead}</Fact> : null}
        {collaborators.length > 0 ? (
          <Fact label={t('study.collaborators')}>
            {collaborators.map(collaborator => (
              <span key={collaborator} className='block'>
                {collaborator}
              </span>
            ))}
          </Fact>
        ) : null}
        <Fact label={t('side_facts.ethics')}>{ethicsText}</Fact>
        {contactEmail ? (
          <Fact label={t('side_facts.contact')}>
            <a
              href={`mailto:${contactEmail}`}
              className='text-primary underline underline-offset-2'
            >
              {contactEmail}
            </a>
          </Fact>
        ) : null}
      </dl>
      <p className='text-muted-foreground text-sm'>
        {t('side_facts.platform')}
      </p>
    </aside>
  );
}
