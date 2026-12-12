import { createQueryClient } from '@/__tests__/test-utils';
import type { OrganizationOption } from '@/app/research/organization-options';
import type { PendingOrganization } from '@/app/research/pending-organization';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OrganizationCombobox from '../organization-combobox';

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

vi.mock('@/services/api/ror-search', () => ({
  searchRor
}));

/** One ROR-only result: absent from FHIR, so picking it stays pending. */
const ROR_ONLY = {
  rorId: '05abcde12',
  name: 'University of Indonesia',
  aliases: [],
  city: 'Depok',
  country: 'Indonesia',
  types: ['education']
};

/** Build `count` distinct ROR results named `ROR 1..n`. */
function makeRorResults(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    rorId: `05ror${index + 1}`,
    name: `ROR ${index + 1}`,
    aliases: [],
    types: ['education']
  }));
}

interface HarnessProps {
  readonly multiple?: boolean;
  readonly hint?: string;
  readonly initialSelected?: OrganizationOption[];
  readonly onPick: (option: OrganizationOption) => void;
  readonly onRemove?: (id: string) => void;
}

/**
 * Stateful wrapper so picks and removals update the field like a real form.
 *
 * @param props - mode, initial selection and spy overrides.
 * @returns The rendered combobox harness.
 */
function Harness({
  multiple = false,
  hint,
  initialSelected = [],
  onPick,
  onRemove
}: HarnessProps): ReactNode {
  const [selected, setSelected] =
    useState<OrganizationOption[]>(initialSelected);

  return (
    <QueryClientProvider client={createQueryClient()}>
      <OrganizationCombobox
        id='sponsor-org'
        label='Sponsor organization'
        hint={hint}
        multiple={multiple}
        selected={selected}
        onPick={option => {
          setSelected(previous =>
            multiple
              ? [...previous.filter(item => item.id !== option.id), option]
              : [option]
          );
          onPick(option);
        }}
        onRemove={id => {
          setSelected(previous => previous.filter(item => item.id !== id));
          onRemove?.(id);
        }}
      />
    </QueryClientProvider>
  );
}

/** Open the search list through the combobox trigger. */
function openList(): void {
  screen.getByRole('combobox', { name: 'Sponsor organization' }).click();
}

describe('OrganizationCombobox', () => {
  beforeEach(() => {
    searchOrganizations.mockReset();
    findOrganizationsByRorIds.mockReset();
    searchRor.mockReset();
    searchOrganizations.mockResolvedValue([
      { id: 'org-1', name: 'Klinik Sehat Jiwa' }
    ]);
    searchRor.mockResolvedValue([ROR_ONLY]);
    findOrganizationsByRorIds.mockResolvedValue(new Map());
  });

  it('renders the passed hint under the label', () => {
    render(
      <Harness
        hint='The institution that owns the study.'
        onPick={vi.fn<(option: OrganizationOption) => void>()}
      />
    );

    expect(
      screen.getByText('The institution that owns the study.')
    ).toBeInTheDocument();
  });

  it('picks a ROR-only organization as a pending pill and closes the list', async () => {
    const user = userEvent.setup();
    const onPick = vi.fn<(option: OrganizationOption) => void>();
    render(<Harness onPick={onPick} />);

    openList();
    await user.type(
      await screen.findByPlaceholderText('Search by name...'),
      'Univ'
    );

    await user.click(
      await screen.findByRole('option', { name: /University of Indonesia/ })
    );

    expect(onPick).toHaveBeenCalledTimes(1);
    const option = onPick.mock.calls[0][0];
    expect(option.id).toBe('ror:05abcde12');
    expect(option.name).toBe('University of Indonesia');
    expect(option.location).toBe('Depok, Indonesia');
    expect(option.pending?.rorId).toBe('05abcde12');

    await waitFor(() => {
      expect(
        screen.queryByRole('option', { name: /University of Indonesia/ })
      ).not.toBeInTheDocument();
    });

    const field = screen.getByRole('button', {
      name: 'Remove University of Indonesia'
    }).parentElement as HTMLElement;
    expect(
      within(field).getByText('University of Indonesia')
    ).toBeInTheDocument();
  });

  it('renders a Plus icon in the footer and adds the query as a pending organization', async () => {
    const user = userEvent.setup();
    const onPick = vi.fn<(option: OrganizationOption) => void>();
    render(<Harness onPick={onPick} />);

    openList();
    await user.type(
      await screen.findByPlaceholderText('Search by name...'),
      'Univ'
    );

    const addButton = await screen.findByRole('button', {
      name: 'Add "Univ" as a new organization'
    });
    const icon = addButton.querySelector('svg.lucide-plus');
    expect(icon).not.toBeNull();
    expect(icon?.getAttribute('aria-hidden')).toBe('true');

    await user.click(addButton);

    const nameInput = (await screen.findByLabelText(
      'Organization name'
    )) as HTMLInputElement;
    expect(nameInput.value).toBe('Univ');

    await user.click(screen.getByRole('button', { name: 'Add organization' }));

    await waitFor(() => {
      expect(onPick).toHaveBeenCalledTimes(1);
    });
    const option = onPick.mock.calls[0][0];
    expect(option.id).toMatch(/^new:/);
    expect(option.name).toBe('Univ');
    const pending: PendingOrganization | undefined = option.pending;
    expect(pending?.key).toBe(option.id);
  });

  it('lists the current selection first, then at most 10 merged results', async () => {
    const user = userEvent.setup();
    searchRor.mockResolvedValue(makeRorResults(12));
    const onPick = vi.fn<(option: OrganizationOption) => void>();
    render(
      <Harness
        initialSelected={[{ id: 'org-1', name: 'Klinik Sehat Jiwa' }]}
        onPick={onPick}
      />
    );

    openList();
    const selected = await screen.findByRole('option', {
      name: /Klinik Sehat Jiwa/
    });
    expect(selected.querySelector('svg.lucide-check')).not.toBeNull();

    await user.type(screen.getByPlaceholderText('Search by name...'), 'Univ');

    await waitFor(() => {
      expect(screen.getAllByRole('option')).toHaveLength(11);
    });

    const options = screen.getAllByRole('option');
    expect(options[0]).toHaveTextContent('Klinik Sehat Jiwa');
    expect(options[0].querySelector('svg.lucide-check')).not.toBeNull();
    expect(options[1]).toHaveTextContent('ROR 1');
    expect(options[10]).toHaveTextContent('ROR 10');
    for (const result of options.slice(1)) {
      expect(result.querySelector('svg.lucide-check')).toBeNull();
    }
    expect(screen.queryByText('ROR 11')).not.toBeInTheDocument();
    expect(screen.queryByText('ROR 12')).not.toBeInTheDocument();
  });
});
