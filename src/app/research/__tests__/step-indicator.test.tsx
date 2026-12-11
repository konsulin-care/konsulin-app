import { render, screen } from '@testing-library/react';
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

describe('StepIndicator', () => {
  beforeEach(() => {
    nav.pathname = '/research/register';
    nav.search = 'id=study-1&page=questionnaire';
  });

  it('marks the current step and shows the mobile progress text', () => {
    render(<StepIndicator page='questionnaire' errorPages={[]} />);

    expect(screen.getByTestId('step-title')).toBeTruthy();
    expect(screen.getByTestId('step-questionnaire')).toBeTruthy();
    expect(screen.getByTestId('step-batch')).toBeTruthy();
    expect(screen.getByTestId('step-review')).toBeTruthy();

    expect(screen.getByTestId('step-questionnaire')).toHaveAttribute(
      'aria-current',
      'step'
    );
    expect(screen.getByTestId('step-title')).not.toHaveAttribute(
      'aria-current'
    );

    expect(screen.getByTestId('step-progress')).toHaveTextContent(
      '2 / 4 · Questionnaires'
    );
  });

  it('links every step to its page in edit mode, keeping the id param', () => {
    nav.pathname = '/research/edit';

    render(<StepIndicator page='questionnaire' errorPages={[]} />);

    const expectations: [string, string][] = [
      ['Details', 'title'],
      ['Questionnaires', 'questionnaire'],
      ['Schedule', 'batch'],
      ['Review', 'review']
    ];
    for (const [name, page] of expectations) {
      const link = screen.getByRole('link', { name });
      expect(link).toHaveAttribute(
        'href',
        `/research/edit?id=study-1&page=${page}`
      );
    }
  });

  it('disables steps after the current one in create mode', () => {
    render(<StepIndicator page='title' errorPages={[]} />);

    expect(screen.getByRole('link', { name: 'Details' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Questionnaires' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Schedule' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Review' })).toBeNull();

    expect(screen.getByTestId('step-questionnaire')).toHaveAttribute(
      'aria-disabled',
      'true'
    );
    expect(screen.getByTestId('step-review')).toHaveAttribute(
      'aria-disabled',
      'true'
    );
  });

  it('marks steps that carry validation errors', () => {
    render(<StepIndicator page='title' errorPages={['batch']} />);

    expect(screen.getByTestId('step-batch-error')).toBeTruthy();
    expect(screen.getByText('Schedule has an error')).toBeTruthy();
    expect(screen.queryByTestId('step-title-error')).toBeNull();
  });
});
