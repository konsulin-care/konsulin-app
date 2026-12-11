import type { PendingOrganization } from '@/app/research/pending-organization';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import OrganizationAddDialog from '../organization-add-dialog';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

/** Props of the dialog as rendered by the tests, minus the mocked handlers. */
interface DialogOverrides {
  readonly initialName?: string;
  readonly existingNames?: readonly string[];
}

/**
 * Renders the dialog with sane defaults and the given overrides.
 *
 * @param overrides - optional initial name and existing organization names
 * @returns the render result plus the onAdd and onClose spies
 */
function renderDialog(overrides: DialogOverrides = {}) {
  const onAdd = vi.fn<(organization: PendingOrganization) => void>();
  const onClose = vi.fn();
  render(
    <OrganizationAddDialog
      open
      initialName={overrides.initialName ?? ''}
      existingNames={overrides.existingNames ?? []}
      onAdd={onAdd}
      onClose={onClose}
    />
  );
  return { onAdd, onClose };
}

describe('OrganizationAddDialog', () => {
  it('prefills the name and saves a new pending organization with the optional fields', async () => {
    const user = userEvent.setup();
    const { onAdd } = renderDialog({ initialName: 'Klinik Sehat Jiwa' });

    const nameInput = screen.getByLabelText(
      'Organization name'
    ) as HTMLInputElement;
    expect(nameInput.value).toBe('Klinik Sehat Jiwa');

    await user.type(screen.getByLabelText('Country'), 'Indonesia');
    const websiteInput = screen.getByLabelText('Website') as HTMLInputElement;
    expect(websiteInput).toHaveAttribute('type', 'url');
    await user.type(websiteInput, 'https://klinik.example.org');

    await user.click(screen.getByRole('button', { name: 'Add organization' }));

    expect(onAdd).toHaveBeenCalledTimes(1);
    const organization = onAdd.mock.calls[0][0];
    expect(organization.key).toMatch(/^new:/);
    expect(organization.name).toBe('Klinik Sehat Jiwa');
    expect(organization.country).toBe('Indonesia');
    expect(organization.website).toBe('https://klinik.example.org');
  });

  it('blocks saving with an inline error when the name is empty', async () => {
    const user = userEvent.setup();
    const { onAdd } = renderDialog();

    const nameInput = screen.getByLabelText('Organization name');
    await user.type(nameInput, '   ');
    await user.click(screen.getByRole('button', { name: 'Add organization' }));

    expect(onAdd).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe(
      'Enter an organization name'
    );
    expect(nameInput).toHaveAttribute('aria-invalid', 'true');
  });

  it('warns when the name matches an already listed organization case-insensitively', async () => {
    const user = userEvent.setup();
    const { onAdd } = renderDialog({
      existingNames: ['Klinik Sehat Jiwa']
    });

    expect(screen.queryByRole('status')).toBeNull();

    await user.type(
      screen.getByLabelText('Organization name'),
      'klinik SEHAT jiwa'
    );
    expect(screen.getByRole('status').textContent).toMatch(/already listed/i);

    await user.click(screen.getByRole('button', { name: 'Add organization' }));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });
});
