'use client';

import AsyncCombobox, {
  type AsyncComboboxOption
} from '@/components/shared/async-combobox';
import { useDebounce } from '@/hooks/useDebounce';
import { useTranslations } from '@/i18n';
import { getAPI } from '@/services/api';
import {
  lookupResearcherByEmail,
  type ResearcherAffiliation,
  type ResearcherInviteResult,
  type ResearcherLookupResult
} from '@/services/api/researcher-directory';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import ResearcherInviteDialog from './researcher-invite-dialog';

/** One collaborating researcher: practitioner role id plus display name. */
export interface CollaboratorResearcher {
  readonly id: string;
  readonly name: string;
}

/** Props of the collaborating researcher field. */
export interface CollaboratorResearcherFieldProps {
  /** Field id, forwarded to the combobox trigger. */
  readonly id: string;
  /** Field label, also the accessible name of the trigger. */
  readonly label: string;
  /** Optional muted helper line rendered under the label. */
  readonly hint?: string;
  /** Current picks, rendered as pills inside the field. */
  readonly selected: readonly CollaboratorResearcher[];
  /** Called with the picked researcher. */
  readonly onPick: (option: CollaboratorResearcher) => void;
  /** Called with the practitioner role id to unpick. */
  readonly onRemove: (id: string) => void;
}

/** Debounce applied before an email is looked up. */
const SEARCH_DEBOUNCE_MS = 300;

/** Search results shown below the current selection. */
const MAX_RESULTS = 10;

/**
 * Loose plausibility check for an email address: local part, `@`, and a
 * domain containing a dot. Keeps the lookup from firing on partial typing.
 *
 * @param email - Trimmed, lowercased candidate.
 * @returns True when the email looks like `local@domain.tld`.
 */
function isPlausibleEmail(email: string): boolean {
  const at = email.indexOf('@');
  if (at <= 0 || at !== email.lastIndexOf('@')) {
    return false;
  }
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  const dot = domain.indexOf('.');
  return (
    local.length > 0 &&
    dot > 0 &&
    dot < domain.length - 1 &&
    !/\s/.test(local) &&
    !/\s/.test(domain)
  );
}

/**
 * Map one affiliation to a combobox row: the role id is the option id, the
 * researcher name the label and the organization the muted second line.
 *
 * @param affiliation - Affiliation returned by the lookup.
 * @param name - Researcher display name, or the searched email as fallback.
 * @returns The combobox option for that affiliation.
 */
function toRoleOption(
  affiliation: ResearcherAffiliation,
  name: string
): AsyncComboboxOption {
  return {
    id: affiliation.practitionerRoleId,
    label: name,
    description: affiliation.organizationName
  };
}

/**
 * Turn a lookup result into combobox rows. Only a registered researcher
 * produces rows; other statuses fall through to the invite footer.
 *
 * @param result - Lookup result, if any.
 * @param email - Email that produced the result.
 * @returns The rows to show below the current picks.
 */
function toRows(
  result: ResearcherLookupResult | undefined,
  email: string
): AsyncComboboxOption[] {
  if (result?.status !== 'researcher') {
    return [];
  }
  const name = result.name ?? email;
  return result.affiliations.map(affiliation =>
    toRoleOption(affiliation, name)
  );
}

/**
 * Collaborating researcher search by exact email.
 *
 * Typing a plausible email triggers a debounced lookup. A registered
 * researcher lists one row per affiliation; an unknown or non-researcher
 * email offers an invite row that opens the invite dialog. A successful
 * invite emits the first returned affiliation as a new pick.
 *
 * @param props - field id, label, optional hint, current picks and the pick/remove handlers
 * @returns The combobox field with its invite dialog.
 */
export default function CollaboratorResearcherField({
  id,
  label,
  hint,
  selected,
  onPick,
  onRemove
}: Readonly<CollaboratorResearcherFieldProps>): ReactNode {
  const t = useTranslations('research');
  const [query, setQuery] = useState('');
  const [inviteEmail, setInviteEmail] = useState<string | null>(null);
  const email = useDebounce(query, SEARCH_DEBOUNCE_MS).trim().toLowerCase();
  const enabled = isPlausibleEmail(email);

  const lookup = useQuery({
    queryKey: ['researcher-lookup', email],
    queryFn: async (): Promise<ResearcherLookupResult> => {
      const API = await getAPI();
      return lookupResearcherByEmail(API, email);
    },
    enabled
  });

  const rows = useMemo(
    () => toRows(enabled ? lookup.data : undefined, email),
    [email, enabled, lookup.data]
  );
  const selectedOptions = useMemo<AsyncComboboxOption[]>(
    () => selected.map(item => ({ id: item.id, label: item.name })),
    [selected]
  );

  const status = enabled ? lookup.data?.status : undefined;
  const canInvite = status === 'not_found' || status === 'not_researcher';

  /** Resolve the picked row back to the option it came from. */
  const handleSelect = (picked: AsyncComboboxOption): void => {
    const row = rows.find(candidate => candidate.id === picked.id);
    if (row !== undefined) onPick({ id: row.id, name: row.label });
  };

  /** Emit the first affiliation of the new researcher and close the dialog. */
  const handleInvited = (result: ResearcherInviteResult): void => {
    const first = result.affiliations[0];
    if (first !== undefined) {
      onPick({ id: first.practitionerRoleId, name: result.name });
    }
    setInviteEmail(null);
  };

  const footer: ReactNode = canInvite ? (
    <div className='border-t p-1'>
      <button
        type='button'
        className='hover:bg-muted flex min-h-11 w-full items-center gap-2 rounded-md px-2 text-start text-sm'
        onClick={() => setInviteEmail(email)}
      >
        <Plus aria-hidden='true' className='h-4 w-4 shrink-0' />
        {t('parties.invite_researcher.row', { email })}
      </button>
    </div>
  ) : undefined;

  return (
    <div className='space-y-2'>
      <AsyncCombobox
        id={id}
        label={label}
        hint={hint}
        placeholder={t('parties.researcher_email_placeholder')}
        multiple
        selected={selectedOptions}
        options={rows}
        query={query}
        onQueryChange={setQuery}
        onSelect={handleSelect}
        onRemove={onRemove}
        loading={enabled && lookup.isFetching}
        maxResults={MAX_RESULTS}
        emptyMessage={t('parties.no_results')}
        footer={footer}
      />

      <ResearcherInviteDialog
        open={inviteEmail !== null}
        email={inviteEmail ?? ''}
        onClose={() => setInviteEmail(null)}
        onInvited={handleInvited}
      />
    </div>
  );
}
