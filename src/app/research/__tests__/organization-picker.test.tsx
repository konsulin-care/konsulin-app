import { createQueryClient } from '@/__tests__/test-utils';
import type { OrganizationOption } from '@/app/research/organization-options';
import type { PendingOrganization } from '@/app/research/pending-organization';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OrganizationPicker from '../organization-picker';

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

const ROR_ONLY = {
  rorId: '05abcde12',
  name: 'University of Indonesia',
  aliases: [],
  city: 'Depok',
  country: 'Indonesia',
  types: ['education']
};

const ROR_STORED = {
  rorId: '05stored1',
  name: 'Bandung Institute of Technology',
  aliases: [],
  city: 'Bandung',
  country: 'Indonesia',
  types: ['education']
};

/**
 * Renders the picker with the given pick spy.
 *
 * @returns the pick spy the component was rendered with.
 */
function renderPicker() {
  const onPick = vi.fn<(option: OrganizationOption) => void>();
  render(
    <QueryClientProvider client={createQueryClient()}>
      <OrganizationPicker
        id='sponsor-org'
        label='Sponsor organization'
        hint='Search the registry or the stored organizations'
        onPick={onPick}
      />
    </QueryClientProvider>
  );
  return onPick;
}

/**
 * Types a query into the search box and waits for the merged list to settle.
 *
 * @param query - text typed into the search input.
 */
async function typeQuery(query: string): Promise<void> {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Sponsor organization'), query);
  await screen.findByRole('button', {
    name: /as a new organization/
  });
}

describe('OrganizationPicker', () => {
  beforeEach(() => {
    searchOrganizations.mockReset();
    findOrganizationsByRorIds.mockReset();
    searchRor.mockReset();
    searchOrganizations.mockResolvedValue([
      { id: 'org-1', name: 'Klinik Sehat Jiwa' }
    ]);
    searchRor.mockResolvedValue([ROR_ONLY, ROR_STORED]);
    findOrganizationsByRorIds.mockResolvedValue(
      new Map([
        ['05stored1', { id: 'org-9', name: 'Bandung Institute of Technology' }]
      ])
    );
  });

  it('lists merged stored and ROR organizations with their location line', async () => {
    renderPicker();
    await typeQuery('Univ');

    const local = await screen.findByRole('button', {
      name: /Klinik Sehat Jiwa/
    });
    expect(local.textContent).toBe('Klinik Sehat Jiwa');

    const rorOnly = screen.getByRole('button', {
      name: /University of Indonesia/
    });
    expect(within(rorOnly).getByText('Depok, Indonesia')).toBeInTheDocument();

    const stored = screen.getByRole('button', {
      name: /Bandung Institute of Technology/
    });
    expect(within(stored).getByText('Bandung, Indonesia')).toBeInTheDocument();

    expect(searchOrganizations).toHaveBeenCalledWith({}, 'Univ');
    expect(searchRor).toHaveBeenCalledWith('Univ');
    expect(findOrganizationsByRorIds).toHaveBeenCalledWith({}, [
      '05abcde12',
      '05stored1'
    ]);
  });

  it('picks a ROR-only organization as a pending option without a dialog', async () => {
    const user = userEvent.setup();
    const onPick = renderPicker();
    await typeQuery('Univ');

    await user.click(
      await screen.findByRole('button', { name: /University of Indonesia/ })
    );

    expect(onPick).toHaveBeenCalledTimes(1);
    const option = onPick.mock.calls[0][0];
    expect(option.id).toBe('ror:05abcde12');
    expect(option.name).toBe('University of Indonesia');
    expect(option.location).toBe('Depok, Indonesia');
    expect(option.pending?.rorId).toBe('05abcde12');
    expect(screen.queryByLabelText('Organization name')).toBeNull();
  });

  it('adds the query as a new pending organization through the dialog', async () => {
    const user = userEvent.setup();
    const onPick = renderPicker();
    await typeQuery('Univ');

    await user.click(
      screen.getByRole('button', {
        name: 'Add "Univ" as a new organization'
      })
    );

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

  it('keeps local results and notes unavailability when the ROR search fails', async () => {
    searchRor.mockRejectedValue(new Error('offline'));
    renderPicker();
    await typeQuery('Univ');

    expect(
      await screen.findByText('ROR search unavailable')
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Klinik Sehat Jiwa/ })
    ).toBeInTheDocument();
  });
});
