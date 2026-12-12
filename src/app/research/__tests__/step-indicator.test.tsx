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
 * Finds a lucide icon svg by its icon class inside a step.
 *
 * @param page - Step page whose item is searched
 * @param icon - Lucide icon name, e.g. `file-text`
 * @returns The matching svg element or null
 */
function stepIcon(page: string, icon: string): Element | null {
  return screen.getByTestId(`step-${page}`).querySelector(`svg.lucide-${icon}`);
}

/**
 * Finds the circular badge span inside a step item.
 *
 * @param page - Step page whose badge is searched
 * @returns The badge element
 */
function stepBadge(page: string): Element {
  const badge = screen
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

    expect(screen.getByText('Details')).toBeTruthy();
    expect(screen.getByText('Questionnaires')).toBeTruthy();
    expect(screen.getByText('Schedule')).toBeTruthy();
    expect(screen.getByText('Review')).toBeTruthy();

    expect(stepIcon('title', 'file-text')).toBeTruthy();
    expect(stepIcon('questionnaire', 'clipboard-list')).toBeTruthy();
    expect(stepIcon('batch', 'calendar-days')).toBeTruthy();
    expect(stepIcon('review', 'list-checks')).toBeTruthy();

    expect(screen.getByTestId('step-title')).toHaveAttribute(
      'aria-current',
      'step'
    );
    expect(screen.getByTestId('step-questionnaire')).not.toHaveAttribute(
      'aria-current'
    );
  });

  it('links every step to its page in edit mode, keeping the id param', () => {
    nav.pathname = '/research/edit';

    render(<StepIndicator page='questionnaire' errorPages={[]} />);

    const expectations: [string, string][] = [
      ['step-title', 'title'],
      ['step-questionnaire', 'questionnaire'],
      ['step-batch', 'batch'],
      ['step-review', 'review']
    ];
    for (const [testId, page] of expectations) {
      const link = screen.getByTestId(testId);
      expect(link).toHaveAttribute(
        'href',
        `/research/edit?id=study-1&page=${page}`
      );
    }
  });

  it('disables steps after the current one in create mode', () => {
    render(<StepIndicator page='title' errorPages={[]} />);

    expect(screen.getByRole('link', { name: /Details/ })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Questionnaires/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Schedule/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Review/ })).toBeNull();

    expect(screen.getByTestId('step-questionnaire')).toHaveAttribute(
      'aria-disabled',
      'true'
    );
    expect(screen.getByTestId('step-review')).toHaveAttribute(
      'aria-disabled',
      'true'
    );
  });

  it('flags errors and completes earlier valid steps', () => {
    render(<StepIndicator page='batch' errorPages={['batch']} />);

    const error = screen.getByTestId('step-batch-error');
    expect(error).toBeTruthy();
    expect(error.querySelector('svg.lucide-circle-alert')).toBeTruthy();
    expect(within(error).getByText('Schedule has an error')).toBeTruthy();
    expect(screen.queryByTestId('step-title-error')).toBeNull();

    const done = screen.getByTestId('step-title');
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

  it('centers connector lines on the badge edges', () => {
    render(<StepIndicator page='title' errorPages={[]} />);

    const connectors = screen.getAllByTestId('step-connector');
    expect(connectors).toHaveLength(3);
    for (const connector of connectors) {
      expect(connector).toHaveClass('left-4.5');
      expect(connector).toHaveClass('-translate-x-1/2');
      expect(connector).toHaveClass('top-9');
      expect(connector).toHaveClass('-bottom-2');
    }
  });

  it('shows the compact header with the current step progress bar', () => {
    render(<StepIndicator page='batch' errorPages={[]} />);

    const header = screen.getByTestId('step-compact');
    expect(within(header).getByTestId('step-progress')).toHaveTextContent(
      'Step 3 of 4 · Schedule'
    );
    expect(within(header).getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      '3'
    );
    expect(within(header).getByRole('progressbar')).toHaveAttribute(
      'aria-valuemax',
      '4'
    );
    expect(header.querySelector('svg.lucide-calendar-days')).toBeTruthy();
  });
});
