import { FabProvider, useFab } from '@/context/fabContext';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ContentActionBar from '../content-action-bar';

const ShareIcon = ({ className }: Readonly<{ className?: string }>) => (
  <svg data-testid='share-icon' className={className} />
);

vi.mock('@/i18n', () => ({
  useTranslations: vi.fn(
    () => (key: string, values?: Record<string, unknown>) => {
      const translations: Record<string, string> = {
        page_actions: 'Page actions',
        cancel_selection: 'Cancel',
        delete_count: 'Delete ({count})'
      };
      return (translations[key] ?? key).replace(
        '{count}',
        String(values?.count ?? '')
      );
    }
  )
}));

const secondaryHandler = vi.fn();
const deleteHandler = vi.fn();
const cancelHandler = vi.fn();

function Harness() {
  const { dispatch } = useFab();
  return (
    <div>
      <ContentActionBar />
      <button
        data-testid='trigger-secondary'
        onClick={() =>
          dispatch({
            type: 'SET_ACTION',
            config: {
              label: 'Update study',
              onAction: vi.fn(),
              secondary: [
                {
                  label: 'Export data',
                  icon: ShareIcon,
                  onAction: secondaryHandler
                }
              ]
            }
          })
        }
      />
      <button
        data-testid='trigger-action'
        onClick={() =>
          dispatch({
            type: 'SET_ACTION',
            config: { label: 'Submit', onAction: vi.fn() }
          })
        }
      />
      <button
        data-testid='trigger-saving'
        onClick={() =>
          dispatch({
            type: 'SET_ACTION',
            config: { label: 'Submit', onAction: vi.fn(), isSaving: true }
          })
        }
      />
      <button
        data-testid='trigger-selection'
        onClick={() =>
          dispatch({
            type: 'SET_SELECTION',
            config: {
              count: 3,
              onDelete: deleteHandler,
              onCancel: cancelHandler
            }
          })
        }
      />
      <button
        data-testid='trigger-idle'
        onClick={() => dispatch({ type: 'CLEAR_ALL' })}
      />
    </div>
  );
}

function renderHarness() {
  return render(
    <FabProvider>
      <Harness />
    </FabProvider>
  );
}

describe('ContentActionBar', () => {
  it('renders nothing when the FAB state is idle', () => {
    const { container } = renderHarness();
    expect(
      container.querySelector('[data-slot="content-action-bar"]')
    ).toBeNull();
    expect(screen.queryByRole('region')).toBeNull();
  });

  it('renders the labelled action button in a region named page_actions', () => {
    renderHarness();
    fireEvent.click(screen.getByTestId('trigger-action'));

    const region = screen.getByRole('region', { name: 'Page actions' });
    expect(region.getAttribute('data-slot')).toBe('content-action-bar');
    const button = screen.getByRole('button', { name: /Submit/ });
    expect(button.hasAttribute('disabled')).toBe(false);
    expect(screen.queryByTestId('content-action-spinner')).toBeNull();
  });

  it('keeps the saving action mounted, disabled, with a spinner beside the label', () => {
    renderHarness();
    fireEvent.click(screen.getByTestId('trigger-saving'));

    const button = screen.getByRole('button', { name: /Submit/ });
    expect(button.hasAttribute('disabled')).toBe(true);
    expect(screen.getByTestId('content-action-spinner')).not.toBeNull();
    expect(button.textContent).toContain('Submit');
  });

  it('calls the selection handlers on click and shows the delete count', () => {
    renderHarness();
    fireEvent.click(screen.getByTestId('trigger-selection'));

    const cancel = screen.getByRole('button', { name: 'Cancel' });
    const remove = screen.getByRole('button', { name: /Delete \(3\)/ });

    deleteHandler.mockClear();
    fireEvent.click(remove);
    expect(deleteHandler).toHaveBeenCalledTimes(1);

    cancelHandler.mockClear();
    fireEvent.click(cancel);
    expect(cancelHandler).toHaveBeenCalledTimes(1);
  });

  it('gives the selection cancel button an accessible name and X icon', () => {
    renderHarness();
    fireEvent.click(screen.getByTestId('trigger-selection'));

    const cancel = screen.getByRole('button', { name: 'Cancel' });
    expect(cancel.getAttribute('aria-label')).toBe('Cancel');
    expect(cancel.querySelector('.lucide-x')).not.toBeNull();
  });

  it('renders the secondary before the primary action', () => {
    renderHarness();
    fireEvent.click(screen.getByTestId('trigger-secondary'));

    const secondary = screen.getByRole('button', { name: 'Export data' });
    const primary = screen.getByRole('button', { name: /Update study/ });
    expect(
      secondary.compareDocumentPosition(primary) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('keeps the secondary accessible name and icon', () => {
    renderHarness();
    fireEvent.click(screen.getByTestId('trigger-secondary'));

    const secondary = screen.getByRole('button', { name: 'Export data' });
    expect(secondary.getAttribute('aria-label')).toBe('Export data');
    expect(
      secondary.querySelector('[data-testid="share-icon"]')
    ).not.toBeNull();
  });

  it('runs the secondary handler guarded on click', () => {
    renderHarness();
    fireEvent.click(screen.getByTestId('trigger-secondary'));
    secondaryHandler.mockClear();

    fireEvent.click(screen.getByRole('button', { name: 'Export data' }));
    expect(secondaryHandler).toHaveBeenCalledTimes(1);
  });

  it('returns to nothing after clearing all state', () => {
    renderHarness();
    fireEvent.click(screen.getByTestId('trigger-action'));
    expect(screen.getByRole('region')).not.toBeNull();

    fireEvent.click(screen.getByTestId('trigger-idle'));
    expect(screen.queryByRole('region')).toBeNull();
  });
});
