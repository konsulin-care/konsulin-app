import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import ReviewStep from '../review-step';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

/**
 * Renders the review step with the given overrides.
 * @param overrides - props to replace on the default draft
 * @returns The navigate spy passed to the component.
 */
function renderReview(
  overrides: Partial<ComponentProps<typeof ReviewStep>> = {}
) {
  const onNavigate = vi.fn();
  render(
    <ReviewStep
      title='Sleep and mood'
      questionnaireCount={2}
      batchCount={3}
      onNavigate={onNavigate}
      preview={<p>Participant preview body</p>}
      {...overrides}
    />
  );
  return onNavigate;
}

describe('ReviewStep', () => {
  it('renders one checklist row for details, questionnaires and schedule', () => {
    renderReview();

    expect(
      screen.getByRole('heading', { name: 'Check before saving' })
    ).toBeTruthy();

    const details = screen.getByTestId('review-row-title');
    expect(details).toHaveTextContent('Details');
    expect(details).toHaveTextContent('Sleep and mood');

    const questionnaires = screen.getByTestId('review-row-questionnaire');
    expect(questionnaires).toHaveTextContent('Questionnaires');
    expect(questionnaires).toHaveTextContent('2 picked');

    const batch = screen.getByTestId('review-row-batch');
    expect(batch).toHaveTextContent('Schedule');
    expect(batch).toHaveTextContent('3 batches');
  });

  it('shows the placeholder when the study has no title yet', () => {
    renderReview({ title: '   ' });

    expect(screen.getByTestId('review-row-title')).toHaveTextContent(
      'Your study title'
    );
  });

  it('navigates to the matching page when a row edit button is clicked', async () => {
    const user = userEvent.setup();
    const onNavigate = renderReview();

    await user.click(screen.getByRole('button', { name: 'Edit Details' }));
    expect(onNavigate).toHaveBeenLastCalledWith('title');

    await user.click(
      screen.getByRole('button', { name: 'Edit Questionnaires' })
    );
    expect(onNavigate).toHaveBeenLastCalledWith('questionnaire');

    await user.click(screen.getByRole('button', { name: 'Edit Schedule' }));
    expect(onNavigate).toHaveBeenLastCalledWith('batch');
    expect(onNavigate).toHaveBeenCalledTimes(3);
  });

  it('renders the preview node under the preview heading', () => {
    renderReview();

    expect(
      screen.getByRole('heading', { name: 'What people will see' })
    ).toBeTruthy();
    const preview = screen.getByTestId('review-preview');
    expect(within(preview).getByText('Participant preview body')).toBeTruthy();
  });
});
