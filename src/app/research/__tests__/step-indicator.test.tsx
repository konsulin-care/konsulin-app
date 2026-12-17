import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import StepIndicator from '../step-indicator';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

const nav = vi.hoisted(() => ({
  pathname: '/research/register',
  search: 'id=study-1&page=questionnaire'
}));

vi.mock('next/navigation', () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search)
}));

/**
 * Returns the desktop rail, which is separate from the compact bar.
 *
 * @returns The rail list element
 */
function rail(): HTMLElement {
  return screen.getByTestId('step-rail');
}

/**
 * Finds a lucide icon svg by its icon class inside a rail step.
 *
 * @param page - Step page whose item is searched
 * @param icon - Lucide icon name, e.g. `file-text`
 * @returns The matching svg element or null
 */
function stepIcon(page: string, icon: string): Element | null {
  return within(rail())
    .getByTestId(`step-${page}`)
    .querySelector(`svg.lucide-${icon}`);
}

/**
 * Finds the circular badge span inside a rail step item.
 *
 * @param page - Step page whose badge is searched
 * @returns The badge element
 */
function stepBadge(page: string): Element {
  const badge = within(rail())
    .getByTestId(`step-${page}`)
    .querySelector('span.rounded-full');
  if (!badge) {
    throw new Error(`step-${page} has no badge`);
  }
  return badge;
}

describe('StepIndicator', () => {
  beforeEach(() => {
    nav.pathname = '/research/register';
    nav.search = 'id=study-1&page=questionnaire';
  });

  it('renders a label and lucide icon per step and marks the current one', () => {
    render(<StepIndicator page='title' errorPages={[]} />);
    const list = within(rail());

    expect(list.getByText('Details')).toBeTruthy();
    expect(list.getByText('Questionnaires')).toBeTruthy();
    expect(list.getByText('Schedule')).toBeTruthy();
    expect(list.getByText('Review')).toBeTruthy();

    expect(stepIcon('title', 'file-text')).toBeTruthy();
    expect(stepIcon('questionnaire', 'clipboard-list')).toBeTruthy();
    expect(stepIcon('batch', 'calendar-days')).toBeTruthy();
    expect(stepIcon('review', 'list-checks')).toBeTruthy();

    expect(list.getByTestId('step-title')).toHaveAttribute(
      'aria-current',
      'step'
    );
    expect(list.getByTestId('step-questionnaire')).not.toHaveAttribute(
      'aria-current'
    );
  });

  it('links every step to its page in edit mode, keeping the id param', () => {
    nav.pathname = '/research/edit';

    render(<StepIndicator page='questionnaire' errorPages={[]} />);
    const list = within(rail());

    const expectations: [string, string][] = [
      ['step-title', 'title'],
      ['step-questionnaire', 'questionnaire'],
      ['step-batch', 'batch'],
      ['step-review', 'review']
    ];
    for (const [testId, page] of expectations) {
      const link = list.getByTestId(testId);
      expect(link).toHaveAttribute(
        'href',
        `/research/edit?id=study-1&page=${page}`
      );
    }
  });

  it('disables steps after the current one in create mode', () => {
    render(<StepIndicator page='title' errorPages={[]} />);
    const list = within(rail());

    expect(list.getByRole('link', { name: /Details/ })).toBeTruthy();
    expect(list.queryByRole('link', { name: /Questionnaires/ })).toBeNull();
    expect(list.queryByRole('link', { name: /Schedule/ })).toBeNull();
    expect(list.queryByRole('link', { name: /Review/ })).toBeNull();

    expect(list.getByTestId('step-questionnaire')).toHaveAttribute(
      'aria-disabled',
      'true'
    );
    expect(list.getByTestId('step-review')).toHaveAttribute(
      'aria-disabled',
      'true'
    );
  });

  it('flags errors and completes earlier valid steps', () => {
    render(<StepIndicator page='batch' errorPages={['batch']} />);
    const list = within(rail());

    const error = list.getByTestId('step-batch-error');
    expect(error).toBeTruthy();
    expect(error.querySelector('svg.lucide-circle-alert')).toBeTruthy();
    expect(within(error).getByText('Schedule has an error')).toBeTruthy();
    expect(list.queryByTestId('step-title-error')).toBeNull();

    const done = list.getByTestId('step-title');
    expect(done.querySelector('svg.lucide-circle-check')).toBeTruthy();
    expect(within(done).getByText('completed')).toBeTruthy();
  });

  it('marks the current badge with tint and a turquoise ring, not solid primary', () => {
    render(<StepIndicator page='batch' errorPages={[]} />);

    const badge = stepBadge('batch');
    expect(badge).toHaveClass('bg-accent');
    expect(badge).toHaveClass('ring-ring/30');
    expect(badge).not.toHaveClass('bg-primary');
  });

  it('gives upcoming badges an opaque card fill', () => {
    render(<StepIndicator page='title' errorPages={[]} />);

    expect(stepBadge('review')).toHaveClass('bg-card');
  });

  it('sticks below the app bar at the app bar height offset', () => {
    render(<StepIndicator page='title' errorPages={[]} />);

    const indicator = screen.getByTestId('step-indicator');
    expect(indicator).toHaveClass('sticky', 'top-[var(--app-bar-h)]', 'z-10');
    expect(indicator).not.toHaveClass('top-0');
    expect(indicator.firstElementChild).toHaveClass(
      'sticky',
      'top-[var(--app-bar-h)]',
      'z-10'
    );
    expect(indicator.firstElementChild).not.toHaveClass('top-0');
  });

  it('centers connector lines on the badge edges', () => {
    render(<StepIndicator page='title' errorPages={[]} />);

    const connectors = within(rail()).getAllByTestId('step-connector');
    expect(connectors).toHaveLength(3);
    for (const connector of connectors) {
      expect(connector).toHaveClass('left-4.5');
      expect(connector).toHaveClass('-translate-x-1/2');
      expect(connector).toHaveClass('top-9');
      expect(connector).toHaveClass('-bottom-2');
    }
  });

  it('lists every compact step as a link named after its label and marks the current one', () => {
    nav.pathname = '/research/edit';
    render(<StepIndicator page='batch' errorPages={[]} />);

    const header = within(screen.getByTestId('step-compact'));
    const labels: [string, string][] = [
      ['step-compact-title', 'Details'],
      ['step-compact-questionnaire', 'Questionnaires'],
      ['step-compact-batch', 'Schedule'],
      ['step-compact-review', 'Review']
    ];
    for (const [testId, label] of labels) {
      expect(header.getByTestId(testId)).toHaveAccessibleName(label);
    }
    expect(header.getByTestId('step-compact-batch')).toHaveAttribute(
      'aria-current',
      'step'
    );
    expect(header.getByTestId('step-compact-title')).not.toHaveAttribute(
      'aria-current'
    );
  });

  it('shows the current label and progress text without a progress bar', () => {
    render(<StepIndicator page='batch' errorPages={[]} />);

    const header = within(screen.getByTestId('step-compact'));
    expect(header.getByTestId('step-progress')).toHaveTextContent(
      'Step 3 of 4 · Schedule'
    );
    expect(header.getByText('Schedule')).toBeTruthy();
    expect(header.queryByRole('progressbar')).toBeNull();
  });

  it('disables compact steps after the current one in create mode', () => {
    render(<StepIndicator page='title' errorPages={[]} />);

    const header = within(screen.getByTestId('step-compact'));
    expect(header.getByTestId('step-compact-title')).toHaveAttribute(
      'href',
      '/research/register?id=study-1&page=title'
    );
    expect(header.queryByRole('link', { name: 'Questionnaires' })).toBeNull();
    expect(header.getByTestId('step-compact-questionnaire')).toHaveAttribute(
      'aria-disabled',
      'true'
    );
    expect(header.getByTestId('step-compact-review')).toHaveAttribute(
      'aria-disabled',
      'true'
    );
  });
});
