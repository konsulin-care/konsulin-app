import type { ResearcherInviteResult } from '@/services/api/researcher-directory';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ResearcherInviteDialog from '../researcher-invite-dialog';

vi.mock('@/i18n', async () => {
  const { i18nMockFactory } = await import('@/__tests__/mocks/i18n-mock');
  return i18nMockFactory();
});

const registerResearcherMock = vi.hoisted(() => vi.fn());
const apiInstance = vi.hoisted(() => ({}));

vi.mock('@/services/api', () => ({
  getAPI: () => Promise.resolve(apiInstance)
}));

vi.mock('@/services/api/researcher-directory', () => ({
  registerResearcher: registerResearcherMock
}));

const ORGS = vi.hoisted(() => ({
  stored: { id: 'Organization/1', name: 'Klinik Sehat Jiwa' },
  ror: {
    id: 'ror:05abcde12',
    name: 'University of Indonesia',
    pending: {
      key: 'ror:05abcde12',
      name: 'University of Indonesia',
      rorId: '05abcde12',
      city: 'Depok',
      country: 'Indonesia',
      website: 'https://ui.ac.id'
    }
  },
  freeform: {
    id: 'new:1',
    name: 'Local Clinic',
    pending: {
      key: 'new:1',
      name: 'Local Clinic',
      country: 'Indonesia'
    }
  }
}));

vi.mock('@/app/research/organization-combobox', async () => {
  const React = await import('react');
  return {
    default: function MockOrganizationCombobox(props: {
      readonly onPick: (option: unknown) => void;
    }) {
      return React.createElement(
        'div',
        { 'data-testid': 'organization-combobox' },
        Object.entries(ORGS).map(([key, option]) =>
          React.createElement(
            'button',
            {
              key,
              type: 'button',
              onClick: () => props.onPick(option)
            },
            `pick ${key}`
          )
        )
      );
    }
  };
});

/** Backend response used by the successful invite tests. */
const INVITE_RESULT: ResearcherInviteResult = {
  practitionerId: 'Practitioner/9',
  name: 'Ada Lovelace',
  created: true,
  invited: true,
  affiliations: [
    {
      practitionerRoleId: 'PractitionerRole/9',
      organizationId: 'Organization/1',
      organizationName: 'Klinik Sehat Jiwa'
    }
  ]
};

interface RenderOverrides {
  readonly onClose?: () => void;
  readonly onInvited?: (result: ResearcherInviteResult) => void;
}

/**
 * Render the dialog with a stable email and spy handlers.
 *
 * @param overrides - optional handler spies.
 * @returns The onClose and onInvited spies.
 */
function renderDialog(overrides: RenderOverrides = {}) {
  const onClose = overrides.onClose ?? vi.fn();
  const onInvited = overrides.onInvited ?? vi.fn();
  render(
    <ResearcherInviteDialog
      open
      email='ada@example.com'
      onClose={onClose}
      onInvited={onInvited}
    />
  );
  return { onClose, onInvited };
}

describe('ResearcherInviteDialog', () => {
  beforeEach(() => {
    registerResearcherMock.mockReset();
    registerResearcherMock.mockResolvedValue(INVITE_RESULT);
  });

  it('posts the email, name and mapped affiliations and reports the result', async () => {
    const user = userEvent.setup();
    const { onInvited } = renderDialog();

    const emailInput = screen.getByLabelText('Email') as HTMLInputElement;
    expect(emailInput.value).toBe('ada@example.com');
    expect(emailInput.readOnly).toBe(true);

    await user.type(screen.getByLabelText('Name'), 'Ada Lovelace');
    await user.click(screen.getByRole('button', { name: 'pick stored' }));
    await user.click(screen.getByRole('button', { name: 'pick ror' }));
    await user.click(screen.getByRole('button', { name: 'pick freeform' }));
    await user.click(screen.getByRole('button', { name: 'Send invite' }));

    await waitFor(() => expect(onInvited).toHaveBeenCalledWith(INVITE_RESULT));

    expect(registerResearcherMock).toHaveBeenCalledTimes(1);
    expect(registerResearcherMock).toHaveBeenCalledWith(apiInstance, {
      email: 'ada@example.com',
      name: 'Ada Lovelace',
      organizations: [
        { id: 'Organization/1' },
        {
          rorId: '05abcde12',
          name: 'University of Indonesia',
          city: 'Depok',
          country: 'Indonesia',
          website: 'https://ui.ac.id'
        },
        { name: 'Local Clinic', country: 'Indonesia' }
      ]
    });
  });

  it('shows the Konsulin default hint and posts no organizations when none is picked', async () => {
    const user = userEvent.setup();
    const { onInvited } = renderDialog();

    expect(
      screen.getByText('No affiliation picked: Konsulin is used.')
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Send invite' }));

    await waitFor(() => expect(onInvited).toHaveBeenCalledWith(INVITE_RESULT));
    expect(registerResearcherMock).toHaveBeenCalledWith(apiInstance, {
      email: 'ada@example.com',
      organizations: []
    });
  });

  it('shows an inline alert and keeps the dialog open when the request fails', async () => {
    const user = userEvent.setup();
    const { onInvited, onClose } = renderDialog();
    registerResearcherMock.mockRejectedValueOnce(new Error('network'));

    await user.click(screen.getByRole('button', { name: 'Send invite' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(
      'Could not invite the researcher. Try again.'
    );
    expect(screen.getByText('Invite a researcher')).toBeInTheDocument();
    expect(onInvited).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});
