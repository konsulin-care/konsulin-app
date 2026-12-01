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
            config: { count: 3, onDelete: vi.fn(), onCancel: vi.fn() }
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
    expect(button.className).toContain('bg-secondary');
    expect(button.className).toContain('text-secondary-foreground');
    expect(button.className).toContain('border-turquoise-deep');
    expect(button.className).toContain('font-semibold');
  });

  it('keeps the saving action mounted, disabled, with a spinner beside the label', () => {
    renderHarness();
    fireEvent.click(screen.getByTestId('trigger-saving'));

    const button = screen.getByRole('button', { name: /Submit/ });
    expect(button.hasAttribute('disabled')).toBe(true);
    expect(screen.getByTestId('content-action-spinner')).not.toBeNull();
    expect(button.textContent).toContain('Submit');
  });

  it('renders cancel and delete-count buttons side by side in selection mode', () => {
    renderHarness();
    fireEvent.click(screen.getByTestId('trigger-selection'));

    const cancel = screen.getByRole('button', { name: 'Cancel' });
    const remove = screen.getByRole('button', { name: /Delete \(3\)/ });

    expect(cancel.parentElement).toBe(remove.parentElement);
    expect(cancel.parentElement?.getAttribute('data-slot')).toBe(
      'content-action-bar'
    );
  });

  it('renders the selection bar on all widths with cancel and delete-count', () => {
    const { container } = renderHarness();
    fireEvent.click(screen.getByTestId('trigger-selection'));

    const region = container.querySelector('[data-slot="content-action-bar"]');
    expect(region?.className).toContain('flex');
    expect(region?.className).not.toContain('hidden');
    expect(screen.getByRole('button', { name: /Delete \(3\)/ })).not.toBeNull();
  });

  it('gives the selection cancel button an X icon and screen-reader label', () => {
    renderHarness();
    fireEvent.click(screen.getByTestId('trigger-selection'));

    const cancel = screen.getByRole('button', { name: 'Cancel' });
    expect(cancel.getAttribute('aria-label')).toBe('Cancel');
    expect(cancel.querySelector('.lucide-x')).not.toBeNull();
    const label = Array.from(cancel.querySelectorAll('span')).find(
      node => node.textContent === 'Cancel'
    );
    expect(label?.className).toContain('max-[359px]:sr-only');
  });

  it('renders the secondary as an outline button before the primary', () => {
    renderHarness();
    fireEvent.click(screen.getByTestId('trigger-secondary'));

    const secondary = screen.getByRole('button', { name: 'Export data' });
    const primary = screen.getByRole('button', { name: /Update study/ });
    expect(secondary.className).toContain('border-border');
    expect(secondary.className).toContain('bg-card');
    expect(
      secondary.compareDocumentPosition(primary) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('shows the bar on all widths when a secondary exists', () => {
    const { container } = renderHarness();
    fireEvent.click(screen.getByTestId('trigger-secondary'));

    const region = container.querySelector('[data-slot="content-action-bar"]');
    expect(region?.className).toContain('flex');
    expect(region?.className).not.toContain('hidden');
    const primary = screen.getByRole('button', { name: /Update study/ });
    expect(primary.className).toContain('flex-1');
    expect(primary.className).toContain('md:flex-none');
  });

  it('hides the bar below md when the primary stands alone', () => {
    const { container } = renderHarness();
    fireEvent.click(screen.getByTestId('trigger-action'));

    const region = container.querySelector('[data-slot="content-action-bar"]');
    expect(region?.className).toContain('hidden');
    expect(region?.className).toContain('md:flex');
  });

  it('keeps the secondary accessible name and hides its label below 360px', () => {
    renderHarness();
    fireEvent.click(screen.getByTestId('trigger-secondary'));

    const secondary = screen.getByRole('button', { name: 'Export data' });
    expect(secondary.getAttribute('aria-label')).toBe('Export data');
    const label = Array.from(secondary.querySelectorAll('span')).find(
      node => node.textContent === 'Export data'
    );
    expect(label?.className).toContain('max-[359px]:sr-only');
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
