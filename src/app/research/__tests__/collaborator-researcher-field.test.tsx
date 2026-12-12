import { createQueryClient } from '@/__tests__/test-utils';
import type {
  ResearcherInviteResult,
  ResearcherLookupResult
} from '@/services/api/researcher-directory';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CollaboratorResearcherField, {
  type CollaboratorResearcher
} from '../collaborator-researcher-field';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('@/hooks/useDebounce', () => ({
  useDebounce: (value: string) => value
}));

const apiInstance = vi.hoisted(() => ({}));

vi.mock('@/services/api', () => ({
  getAPI: () => Promise.resolve(apiInstance)
}));

const lookupResearcherByEmailMock = vi.hoisted(() => vi.fn());

vi.mock('@/services/api/researcher-directory', () => ({
  lookupResearcherByEmail: lookupResearcherByEmailMock
}));

vi.mock('@/app/research/researcher-invite-dialog', async () => {
  const React = await import('react');
  return {
    default: function MockInviteDialog(props: {
      readonly open: boolean;
      readonly email: string;
      readonly onInvited: (result: ResearcherInviteResult) => void;
    }) {
      if (!props.open) return null;
      return React.createElement(
        'div',
        { role: 'dialog', 'aria-label': 'Invite a researcher' },
        React.createElement(
          'p',
          { 'data-testid': 'invite-email' },
          props.email
        ),
        React.createElement(
          'button',
          {
            type: 'button',
            onClick: () => props.onInvited(INVITE_RESULT)
          },
          'Send invite'
        )
      );
    }
  };
});

/** Lookup result for a registered researcher with two affiliations. */
const RESEARCHER_LOOKUP: ResearcherLookupResult = {
  status: 'researcher',
  practitionerId: 'Practitioner/1',
  name: 'Ada Lovelace',
  affiliations: [
    {
      practitionerRoleId: 'PractitionerRole/1',
      organizationId: 'Organization/1',
      organizationName: 'Klinik Sehat Jiwa'
    },
    {
      practitionerRoleId: 'PractitionerRole/2',
      organizationId: 'Organization/2',
      organizationName: 'University of Indonesia'
    }
  ]
};

/** Backend response used by the successful invite test. */
const INVITE_RESULT: ResearcherInviteResult = {
  practitionerId: 'Practitioner/9',
  name: 'Grace Hopper',
  created: true,
  invited: true,
  affiliations: [
    {
      practitionerRoleId: 'PractitionerRole/9',
      organizationId: 'Organization/9',
      organizationName: 'Local Clinic'
    }
  ]
};

interface HarnessProps {
  readonly hint?: string;
  readonly onPick: (option: CollaboratorResearcher) => void;
  readonly onRemove?: (id: string) => void;
}

/**
 * Stateful wrapper so picks update the field like a real form.
 *
 * @param props - spy handlers.
 * @returns The rendered field harness.
 */
function Harness({ hint, onPick, onRemove }: HarnessProps): ReactNode {
  const [selected, setSelected] = useState<CollaboratorResearcher[]>([]);

  return (
    <QueryClientProvider client={createQueryClient()}>
      <CollaboratorResearcherField
        id='collaborators'
        label='Collaborating researchers'
        hint={hint}
        selected={selected}
        onPick={option => {
          setSelected(previous => [
            ...previous.filter(item => item.id !== option.id),
            option
          ]);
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
  screen.getByRole('combobox', { name: 'Collaborating researchers' }).click();
}

/**
 * Render the harness and type an email into the search input.
 *
 * @param email - Email to type.
 * @returns The user event instance.
 */
async function searchEmail(
  email: string
): Promise<ReturnType<typeof userEvent.setup>> {
  const user = userEvent.setup();
  render(<Harness onPick={vi.fn()} />);
  openList();
  await user.type(
    await screen.findByPlaceholderText('Search by email...'),
    email
  );
  return user;
}

describe('CollaboratorResearcherField', () => {
  beforeEach(() => {
    lookupResearcherByEmailMock.mockReset();
    lookupResearcherByEmailMock.mockResolvedValue(RESEARCHER_LOOKUP);
  });

  it('renders the passed hint under the label', () => {
    render(
      <Harness
        hint='Konsulin researchers who get full data access.'
        onPick={vi.fn()}
      />
    );

    expect(
      screen.getByText('Konsulin researchers who get full data access.')
    ).toBeInTheDocument();
  });

  it('lists one row per affiliation and picks the practitioner role id', async () => {
    const user = userEvent.setup();
    const onPick = vi.fn<(option: CollaboratorResearcher) => void>();
    render(<Harness onPick={onPick} />);

    openList();
    await user.type(
      await screen.findByPlaceholderText('Search by email...'),
      'ada@example.com'
    );

    expect(await screen.findByText('Klinik Sehat Jiwa')).toBeInTheDocument();
    const rows = screen.getAllByRole('option');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Ada Lovelace');
    expect(rows[0].textContent).toContain('Klinik Sehat Jiwa');
    expect(rows[1].textContent).toContain('University of Indonesia');

    expect(lookupResearcherByEmailMock).toHaveBeenCalledWith(
      apiInstance,
      'ada@example.com'
    );

    await user.click(rows[1]);

    await waitFor(() => {
      expect(onPick).toHaveBeenCalledWith({
        id: 'PractitionerRole/2',
        name: 'Ada Lovelace'
      });
    });
  });

  it.each(['not_found', 'not_researcher'] as const)(
    'offers a Plus-icon invite row for a %s email that opens the dialog prefilled',
    async status => {
      lookupResearcherByEmailMock.mockResolvedValue({
        status,
        affiliations: []
      });
      const user = await searchEmail('new@example.com');

      const inviteButton = await screen.findByRole('button', {
        name: 'Invite new@example.com as researcher'
      });
      const icon = inviteButton.querySelector('svg.lucide-plus');
      expect(icon).not.toBeNull();
      expect(icon?.getAttribute('aria-hidden')).toBe('true');

      await user.click(inviteButton);

      expect(await screen.findByTestId('invite-email')).toHaveTextContent(
        'new@example.com'
      );
    }
  );

  it('picks the first affiliation of a successful invite and closes the dialog', async () => {
    lookupResearcherByEmailMock.mockResolvedValue({
      status: 'not_found',
      affiliations: []
    });
    const user = userEvent.setup();
    const onPick = vi.fn<(option: CollaboratorResearcher) => void>();
    render(<Harness onPick={onPick} />);

    openList();
    await user.type(
      await screen.findByPlaceholderText('Search by email...'),
      'grace@example.com'
    );

    await user.click(
      await screen.findByRole('button', {
        name: 'Invite grace@example.com as researcher'
      })
    );
    await user.click(
      await screen.findByRole('button', { name: 'Send invite' })
    );

    await waitFor(() => {
      expect(onPick).toHaveBeenCalledWith({
        id: 'PractitionerRole/9',
        name: 'Grace Hopper'
      });
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});
