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
        data-testid='trigger-menu'
        onClick={() =>
          dispatch({
            type: 'SET_MENU',
            config: {
              icon: ShareIcon,
              actions: [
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

  it('floats below md at the FAB position with rounded primary and circular secondary', () => {
    renderHarness();
    fireEvent.click(screen.getByTestId('trigger-secondary'));

    const region = screen.getByRole('region', { name: 'Page actions' });
    expect(region).toHaveClass(
      'fixed',
      'right-6',
      'bottom-[calc(1.5rem+env(safe-area-inset-bottom))]',
      'z-50'
    );
    expect(region).not.toHaveClass('border-t');

    const primary = screen.getByRole('button', { name: /Update study/ });
    expect(primary).toHaveClass('h-14', 'rounded-full');

    const secondary = screen.getByRole('button', { name: 'Export data' });
    expect(secondary).toHaveClass('h-14', 'w-14', 'rounded-full');
    expect(secondary).toHaveClass('border', 'border-border');
    expect(secondary).not.toHaveClass('border-0');
    const label = secondary.querySelector('span');
    expect(label).toHaveClass('hidden', 'md:inline');
  });

  it('outlines menu-mode pills on mobile and keeps them borderless from md', () => {
    renderHarness();
    fireEvent.click(screen.getByTestId('trigger-menu'));

    const pill = screen.getByRole('button', { name: 'Export data' });
    expect(pill).toHaveClass('border', 'border-border', 'md:border-0');
    expect(pill).not.toHaveClass('border-0');
  });

  it('renders the sticky strip from md with an h-12 primary and ghost secondary', () => {
    renderHarness();
    fireEvent.click(screen.getByTestId('trigger-secondary'));

    const region = screen.getByRole('region', { name: 'Page actions' });
    expect(region).toHaveClass('md:sticky', 'md:bottom-0', 'md:border-t');
    expect(region).toHaveClass('items-center');

    const primary = screen.getByRole('button', { name: /Update study/ });
    expect(primary).toHaveClass('md:h-12', 'rounded-full');

    const secondary = screen.getByRole('button', { name: 'Export data' });
    expect(secondary).toHaveClass('md:h-11');
    expect(secondary).toHaveClass(
      'md:border-0',
      'rounded-full',
      'md:bg-transparent',
      'md:shadow-none'
    );
  });

  it('floats selection mode with circular cancel and destructive pill', () => {
    renderHarness();
    fireEvent.click(screen.getByTestId('trigger-selection'));

    const cancel = screen.getByRole('button', { name: 'Cancel' });
    expect(cancel).toHaveClass('h-14', 'w-14', 'rounded-full');

    const remove = screen.getByRole('button', { name: /Delete \(3\)/ });
    expect(remove).toHaveClass('h-14', 'rounded-full', 'bg-destructive');
  });

  it('hides the floating bar on scroll down and returns on scroll up', () => {
    renderHarness();
    fireEvent.click(screen.getByTestId('trigger-secondary'));
    const region = screen.getByRole('region', { name: 'Page actions' });

    Object.defineProperty(window, 'scrollY', {
      configurable: true,
      value: 200,
      writable: true
    });
    fireEvent.scroll(window);
    expect(region).toHaveClass('translate-y-[100px]', 'opacity-0');

    Object.defineProperty(window, 'scrollY', {
      configurable: true,
      value: 100,
      writable: true
    });
    fireEvent.scroll(window);
    expect(region).toHaveClass('translate-y-0', 'opacity-100');
  });
});
