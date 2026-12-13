import { createQueryClient } from '@/__tests__/test-utils';
import { StudyPartiesFields } from '@/app/research/study-parties-fields';
import type { StudyPartiesFormValues } from '@/app/research/study-parties-schema';
import type { ResearcherRole } from '@/services/api/researcher-roles';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useForm, useWatch } from 'react-hook-form';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('@/services/api', () => ({
  getAPI: () => Promise.resolve({})
}));

const searchOrganizations = vi.hoisted(() => vi.fn());
const findOrganizationsByRorIds = vi.hoisted(() => vi.fn());
const searchRor = vi.hoisted(() => vi.fn());

vi.mock('@/services/api/party-search', () => ({
  searchOrganizations,
  findOrganizationsByRorIds
}));

vi.mock('@/services/api/ror-search', () => ({ searchRor }));

const lookupResearcherByEmail = vi.hoisted(() => vi.fn());

vi.mock('@/services/api/researcher-directory', () => ({
  lookupResearcherByEmail,
  registerResearcher: vi.fn()
}));

const useStudyPartyNames = vi.hoisted(() => vi.fn());

vi.mock('@/app/research/use-study-party-names', () => ({ useStudyPartyNames }));

vi.mock('@/hooks/useDebounce', () => ({
  useDebounce: (value: string) => value
}));

const ROR_ONLY = {
  rorId: '05abcde12',
  name: 'University of Indonesia',
  aliases: [],
  city: 'Depok',
  country: 'Indonesia',
  types: ['education']
};

const ROLES: ResearcherRole[] = [
  { id: 'role-1', organizationId: 'org-1' },
  { id: 'role-2' }
];

const RESEARCHER_LOOKUP = {
  status: 'researcher' as const,
  practitionerId: 'Practitioner/9',
  name: 'Budi Santoso',
  affiliations: [
    {
      practitionerRoleId: 'PractitionerRole/9',
      organizationId: 'org-1',
      organizationName: 'Klinik Sehat Jiwa'
    }
  ]
};

/**
 * Renders the field group with a live view of the form values.
 *
 * @param props - optional lock flag, researcher roles, contact email and stored
 * party ids used as the form defaults
 * @returns the rendered field group and its value probe
 */
function Harness({
  piLocked,
  contactEmail = '',
  researcherRoles = ROLES,
  sponsorOrganizationId,
  collaboratorRoleIds = [],
  collaboratorOrganizationIds = []
}: Readonly<{
  piLocked?: boolean;
  contactEmail?: string;
  researcherRoles?: ResearcherRole[];
  sponsorOrganizationId?: string;
  collaboratorRoleIds?: string[];
  collaboratorOrganizationIds?: string[];
}>) {
  const { control } = useForm<StudyPartiesFormValues>({
    defaultValues: {
      principalInvestigatorRoleId: '',
      contactEmail,
      sponsorOrganizationId,
      collaboratorRoleIds,
      collaboratorOrganizationIds,
      newOrganizations: []
    }
  });
  const values = useWatch({ control });

  return (
    <QueryClientProvider client={createQueryClient()}>
      <StudyPartiesFields
        control={control}
        researcherRoles={researcherRoles}
        piLocked={piLocked}
      />
      <output data-testid='form-values'>{JSON.stringify(values)}</output>
    </QueryClientProvider>
  );
}

/** Reads the live form values rendered by the harness. */
function formValues(): StudyPartiesFormValues {
  const text = screen.getByTestId('form-values').textContent ?? '{}';
  return JSON.parse(text) as StudyPartiesFormValues;
}

/**
 * Opens a combobox field, types a query and picks a result row.
 *
 * @param label - accessible name of the combobox trigger.
 * @param query - text typed into the search input.
 * @param resultName - name of the result row expected to appear.
 * @returns the picked result option.
 */
async function pickResult(
  label: string,
  query: string,
  resultName: string
): Promise<HTMLElement> {
  const user = userEvent.setup();
  const trigger = screen.queryByRole('combobox', { name: label });
  if (trigger === null) {
    await user.type(screen.getByLabelText(label), query);
    const row = await screen.findByRole('button', {
      name: new RegExp(resultName)
    });
    await user.click(row);
    return row;
  }
  await user.click(trigger);
  const inputs = await screen.findAllByPlaceholderText('Search by name...');
  const input = inputs[inputs.length - 1];
  await user.clear(input);
  await user.type(input, query);
  const option = await screen.findByRole('option', {
    name: new RegExp(resultName)
  });
  await user.click(option);
  await user.keyboard('{Escape}');
  return option;
}

describe('StudyPartiesFields', () => {
  beforeEach(() => {
    searchOrganizations.mockReset();
    findOrganizationsByRorIds.mockReset();
    searchRor.mockReset();
    lookupResearcherByEmail.mockReset();
    useStudyPartyNames.mockReset();
    useStudyPartyNames.mockReturnValue({});
    searchOrganizations.mockResolvedValue([
      { id: 'org-1', name: 'Klinik Sehat Jiwa' }
    ]);
    lookupResearcherByEmail.mockResolvedValue(RESEARCHER_LOOKUP);
    searchRor.mockResolvedValue([ROR_ONLY]);
    findOrganizationsByRorIds.mockResolvedValue(new Map());
  });

  it('renders the principal investigator select limited to the given roles without a contact email input', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    const select = screen.getByLabelText('Principal investigator');
    expect(select).toBeEnabled();
    const options = Array.from(select.querySelectorAll('option')).filter(
      option => option.value !== ''
    );
    expect(options.map(option => option.value)).toEqual(['role-1', 'role-2']);

    await user.selectOptions(select, 'role-2');
    expect(formValues().principalInvestigatorRoleId).toBe('role-2');

    expect(screen.queryByRole('textbox', { name: 'Contact email' })).toBeNull();
  });

  it('shows the form contact email as read-only text labelled Contact email', () => {
    render(<Harness contactEmail='lead@konsulin.care' />);

    const contact = screen.getByLabelText('Contact email');
    expect(contact.tagName).toBe('OUTPUT');
    expect(contact).toHaveTextContent('lead@konsulin.care');
  });

  it('renders a translated hint under each party field', () => {
    render(<Harness />);

    expect(
      screen.getByText(
        "The institution that owns the study. Participants see it as the study's group. Its members get full data access."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Konsulin researchers who get full data access. Only you can edit the study.'
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Partners that recruit through their own link. They see only the participants they recruited.'
      )
    ).toBeInTheDocument();
  });

  it('renders the locked principal investigator as static text without a select', () => {
    render(<Harness piLocked />);

    expect(screen.getByText('Principal investigator')).toBeInTheDocument();
    expect(screen.getByText('You')).toBeInTheDocument();
    expect(
      screen.getByText(
        'The study keeps your own researcher role. It cannot be transferred.'
      )
    ).toBeInTheDocument();
    expect(document.querySelector('select')).toBeNull();
    expect(screen.queryByText(/role-1/)).toBeNull();
    expect(screen.queryByText(/role-2/)).toBeNull();
  });

  it('renders the principal investigator as static text when exactly one role is given', () => {
    render(<Harness researcherRoles={[ROLES[0]]} />);

    expect(screen.getByText('Principal investigator')).toBeInTheDocument();
    expect(screen.getByText('You')).toBeInTheDocument();
    expect(
      screen.getByText(
        'The study keeps your own researcher role. It cannot be transferred.'
      )
    ).toBeInTheDocument();
    expect(document.querySelector('select')).toBeNull();
    expect(screen.queryByText(/role-1/)).toBeNull();
  });

  it('keeps the principal investigator select when several roles are given', () => {
    render(<Harness researcherRoles={ROLES} />);

    expect(screen.getByLabelText('Principal investigator')).toBeEnabled();
    expect(screen.queryByText('You')).toBeNull();
  });

  it('appends a collaborating researcher practitioner role id and drops it when its pill is removed', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    const trigger = screen.getByRole('combobox', {
      name: 'Collaborating researchers'
    });
    await user.click(trigger);
    await user.type(
      await screen.findByPlaceholderText('Search by email...'),
      'budi@example.com'
    );

    const row = await screen.findByRole('option', { name: /Budi Santoso/ });
    await user.click(row);

    await waitFor(() => {
      expect(formValues().collaboratorRoleIds).toEqual(['PractitionerRole/9']);
    });
    expect(lookupResearcherByEmail).toHaveBeenCalledWith(
      {},
      'budi@example.com'
    );
    expect(
      screen.getByRole('button', { name: 'Remove Budi Santoso' })
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Remove Budi Santoso' })
    );
    expect(formValues().collaboratorRoleIds).toEqual([]);
  });

  it('appends a searched organization id to the collaborators and drops it on removal', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await pickResult(
      'Collaborating organizations',
      'Sehat',
      'Klinik Sehat Jiwa'
    );
    await waitFor(() => {
      expect(formValues().collaboratorOrganizationIds).toEqual(['org-1']);
    });
    expect(searchOrganizations).toHaveBeenCalledWith({}, 'Sehat');

    await user.click(
      screen.getByRole('button', { name: 'Remove Klinik Sehat Jiwa' })
    );
    expect(formValues().collaboratorOrganizationIds).toEqual([]);
  });

  it('appends each picked collaborator organization once and removes it by pill', async () => {
    const user = userEvent.setup();
    searchOrganizations.mockResolvedValue([
      { id: 'org-1', name: 'Klinik Sehat Jiwa' },
      { id: 'org-2', name: 'Klinik Bugar' }
    ]);
    render(<Harness />);

    await pickResult(
      'Collaborating organizations',
      'Klinik',
      'Klinik Sehat Jiwa'
    );
    await waitFor(() => {
      expect(formValues().collaboratorOrganizationIds).toEqual(['org-1']);
    });

    await pickResult('Collaborating organizations', 'Bugar', 'Klinik Bugar');
    await waitFor(() => {
      expect(formValues().collaboratorOrganizationIds).toEqual([
        'org-1',
        'org-2'
      ]);
    });

    await user.click(
      screen.getByRole('button', { name: 'Remove Klinik Sehat Jiwa' })
    );
    expect(formValues().collaboratorOrganizationIds).toEqual(['org-2']);
  });

  it('picks a ROR-only organization for the collaborators as a pending chip', async () => {
    render(<Harness />);

    await pickResult(
      'Collaborating organizations',
      'Univ',
      'University of Indonesia'
    );

    await waitFor(() => {
      expect(formValues().collaboratorOrganizationIds).toEqual([
        'ror:05abcde12'
      ]);
    });
    expect(formValues().newOrganizations).toEqual([
      expect.objectContaining({
        key: 'ror:05abcde12',
        name: 'University of Indonesia',
        rorId: '05abcde12'
      })
    ]);
    expect(
      screen.getByRole('button', { name: 'Remove University of Indonesia' })
    ).toBeInTheDocument();
  });

  it('uses the organization combobox for the sponsor and replaces its single pill on a new pick', async () => {
    render(<Harness />);

    await pickResult('Sponsor organization', 'Sehat', 'Klinik Sehat Jiwa');

    await waitFor(() => {
      expect(formValues().sponsorOrganizationId).toBe('org-1');
    });
    expect(
      screen.getByRole('button', { name: 'Remove Klinik Sehat Jiwa' })
    ).toBeInTheDocument();

    await pickResult('Sponsor organization', 'Univ', 'University of Indonesia');

    await waitFor(() => {
      expect(formValues().sponsorOrganizationId).toBe('ror:05abcde12');
    });
    expect(
      screen.queryByRole('button', { name: 'Remove Klinik Sehat Jiwa' })
    ).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Remove University of Indonesia' })
    ).toBeInTheDocument();
  });

  it('removing the sponsor pill clears the id and drops its pending organization', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await pickResult('Sponsor organization', 'Univ', 'University of Indonesia');
    await waitFor(() => {
      expect(formValues().newOrganizations).toHaveLength(1);
    });

    await user.click(
      screen.getByRole('button', { name: 'Remove University of Indonesia' })
    );

    expect(formValues().sponsorOrganizationId).toBeUndefined();
    expect(formValues().newOrganizations).toEqual([]);
  });

  it('shows the resolved names of stored parties instead of their ids', () => {
    useStudyPartyNames.mockReturnValue({
      'org-sponsor': 'Klinik Sehat Jiwa',
      'org-collab': 'Beta Org',
      'role-1': 'Budi Santoso'
    });
    render(
      <Harness
        sponsorOrganizationId='org-sponsor'
        collaboratorOrganizationIds={['org-collab']}
        collaboratorRoleIds={['role-1']}
      />
    );

    expect(screen.getByText('Klinik Sehat Jiwa')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Remove Klinik Sehat Jiwa' })
    ).toBeInTheDocument();
    expect(screen.getByText('Beta Org')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Remove Beta Org' })
    ).toBeInTheDocument();
    expect(screen.getByText('Budi Santoso')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Remove Budi Santoso' })
    ).toBeInTheDocument();
    expect(screen.queryByText('org-sponsor')).toBeNull();
    expect(screen.queryByText('org-collab')).toBeNull();
    expect(screen.queryByText('role-1')).toBeNull();
  });

  it('falls back to the raw id when the name map does not resolve it', () => {
    render(
      <Harness
        sponsorOrganizationId='org-unknown'
        collaboratorOrganizationIds={['org-unknown-collab']}
        collaboratorRoleIds={['role-unknown']}
      />
    );

    expect(screen.getByText('org-unknown')).toBeInTheDocument();
    expect(screen.getByText('org-unknown-collab')).toBeInTheDocument();
    expect(screen.getByText('role-unknown')).toBeInTheDocument();
  });

  it('removing a pending organization pill drops it from newOrganizations', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await pickResult(
      'Collaborating organizations',
      'Univ',
      'University of Indonesia'
    );
    await waitFor(() => {
      expect(formValues().newOrganizations).toHaveLength(1);
    });

    await user.click(
      screen.getByRole('button', { name: 'Remove University of Indonesia' })
    );

    expect(formValues().collaboratorOrganizationIds).toEqual([]);
    expect(formValues().newOrganizations).toEqual([]);
  });
});
