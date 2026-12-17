import enPageHeader from '@/messages/en/page-header.json';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ActionFab } from '../action-button';
import { FabOverlay } from '../overlay';
import { SelectionFab } from '../selection-button';
import { FabToggleButton } from '../toggle-button';
import { FabToggleShell } from '../toggle-shell';
import { actionVariantStyles } from '../variant-styles';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

describe('FabToggleButton', () => {
  it('calls onToggle when clicked and reflects isOpen via aria-expanded', async () => {
    const onToggle = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <FabToggleButton isOpen={false} onToggle={onToggle} />
    );

    const button = screen.getByRole('button', {
      name: enPageHeader.open_menu
    });
    expect(button).toHaveAttribute('aria-expanded', 'false');

    await user.click(button);
    expect(onToggle).toHaveBeenCalledTimes(1);

    rerender(<FabToggleButton isOpen onToggle={onToggle} />);
    expect(
      screen.getByRole('button', { name: enPageHeader.close_menu })
    ).toHaveAttribute('aria-expanded', 'true');
  });

  it('is disabled and does not call onToggle when clicked while disabled', async () => {
    const onToggle = vi.fn();
    const user = userEvent.setup();
    render(<FabToggleButton isOpen={false} onToggle={onToggle} disabled />);

    const button = screen.getByRole('button', {
      name: enPageHeader.open_menu
    });
    expect(button).toBeDisabled();

    await user.click(button);
    expect(onToggle).not.toHaveBeenCalled();
  });
});

describe('SelectionFab', () => {
  it('calls onDelete and names the button with the selected count', async () => {
    const onDelete = vi.fn();
    const user = userEvent.setup();
    const label = enPageHeader.delete_count.replace('{count}', '3');
    render(<SelectionFab config={{ count: 3, onDelete, onCancel: vi.fn() }} />);

    const button = screen.getByRole('button', { name: label });
    expect(button).toHaveAccessibleName(/\b3\b/);

    await user.click(button);
    expect(onDelete).toHaveBeenCalledTimes(1);
  });
});

describe('ActionFab', () => {
  it('calls onAction when clicked', async () => {
    const onAction = vi.fn();
    const user = userEvent.setup();
    render(
      <ActionFab config={{ label: 'Save', onAction, variant: 'primary' }} />
    );

    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('is disabled and does not call onAction when clicked while disabled', async () => {
    const onAction = vi.fn();
    const user = userEvent.setup();
    render(<ActionFab config={{ label: 'Save', onAction, disabled: true }} />);

    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toBeDisabled();

    await user.click(button);
    expect(onAction).not.toHaveBeenCalled();
  });

  it.each(['primary', 'danger', 'secondary', 'ghost'] as const)(
    'maps the %s variant to the shared variant style classes',
    variant => {
      render(
        <ActionFab config={{ label: 'Action', onAction: vi.fn(), variant }} />
      );

      const button = screen.getByRole('button', { name: 'Action' });
      expect(button).toHaveClass(...actionVariantStyles[variant].split(' '));
    }
  );

  it('renders an h-14 rounded-full pill with a label when label exists', () => {
    render(<ActionFab config={{ label: 'Save', onAction: vi.fn() }} />);

    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toHaveClass('h-14', 'rounded-full', 'px-6');
    expect(screen.getByText('Save')).toBeInTheDocument();
  });

  it('renders an h-14 circle when no label exists', () => {
    render(<ActionFab config={{ onAction: vi.fn() }} />);

    const button = screen.getByRole('button');
    expect(button).toHaveClass('h-14', 'w-14', 'rounded-full');
    expect(button.querySelector('span')).toBeNull();
  });
});

describe('FabOverlay', () => {
  it('calls onClose when the backdrop is clicked', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<FabOverlay onClose={onClose} />);

    await user.click(
      screen.getByRole('button', { name: enPageHeader.close_menu })
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('FabToggleShell', () => {
  it('renders children when open', () => {
    render(
      <FabToggleShell isOpen onClose={vi.fn()} onToggle={vi.fn()}>
        <span>Child Content</span>
      </FabToggleShell>
    );
    expect(screen.getByText('Child Content')).toBeInTheDocument();
  });

  it('hides children when closed', () => {
    render(
      <FabToggleShell isOpen={false} onClose={vi.fn()} onToggle={vi.fn()}>
        <span>Child Content</span>
      </FabToggleShell>
    );
    expect(screen.queryByText('Child Content')).not.toBeInTheDocument();
  });
});
