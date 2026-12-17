import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ResearchFormLayout from '../research-form-layout';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

const ROOT_CLASSES = [
  'lg:grid',
  'lg:grid-cols-[13rem_minmax(0,1fr)]',
  'lg:gap-8',
  'xl:grid-cols-[13rem_minmax(0,42rem)_minmax(0,1fr)]'
];

const STEPPER_CLASSES = [
  'bg-background',
  'sticky',
  'top-[var(--app-bar-h)]',
  'z-10',
  'lg:top-[var(--app-bar-h)]',
  'lg:flex',
  'lg:h-[calc(100dvh-var(--app-bar-h))]',
  'lg:items-center',
  'lg:self-start'
];

const FORM_CLASSES = ['min-w-0', 'max-w-2xl', 'space-y-4'];

const PREVIEW_CLASSES = [
  'hidden',
  'xl:block',
  'xl:sticky',
  'xl:top-4',
  'xl:self-start',
  'xl:max-h-[calc(100vh-2rem)]',
  'xl:overflow-y-auto'
];

/**
 * Renders the layout with sentinel stepper, preview and form content.
 * @param showPreview - whether the preview aside should render
 */
function renderLayout(showPreview = true): void {
  render(
    <ResearchFormLayout
      stepper={<nav data-testid='steps'>Step rail</nav>}
      preview={<p data-testid='preview-body'>Participant preview</p>}
      showPreview={showPreview}
    >
      <p data-testid='form-body'>Step content</p>
    </ResearchFormLayout>
  );
}

describe('ResearchFormLayout', () => {
  it('puts the stepper rail and the capped form column in a responsive grid', () => {
    renderLayout();

    const root = screen.getByTestId('research-form-layout');
    expect(root).toHaveClass(...ROOT_CLASSES);

    const stepper = screen.getByTestId('form-stepper');
    expect(stepper).toHaveClass(...STEPPER_CLASSES);
    expect(stepper).not.toHaveClass('lg:top-4');
    expect(within(stepper).getByTestId('steps')).toBeTruthy();

    const form = screen.getByTestId('form-fields');
    expect(form).toHaveClass(...FORM_CLASSES);
    expect(within(form).getByTestId('form-body')).toBeTruthy();
  });

  it('renders the preview node inside the live-preview aside', () => {
    renderLayout();

    const aside = screen.getByTestId('live-preview');
    expect(aside).toHaveClass(...PREVIEW_CLASSES);
    expect(aside).toHaveAttribute('aria-label', 'What people will see');
    expect(within(aside).getByTestId('preview-body')).toBeTruthy();
  });

  it('wraps the preview in a bordered card with a visible heading', () => {
    renderLayout();

    const aside = screen.getByTestId('live-preview');
    const card = within(aside).getByTestId('preview-card');
    expect(card).toHaveClass('bg-card', 'rounded-lg', 'border', 'p-4');
    expect(
      within(card).getByRole('heading', { name: 'What people will see' })
    ).toBeTruthy();
    expect(within(card).getByTestId('preview-body')).toBeTruthy();
  });

  it('omits the live-preview aside when the preview is hidden', () => {
    renderLayout(false);

    expect(screen.queryByTestId('live-preview')).toBeNull();
    expect(screen.queryByTestId('preview-body')).toBeNull();
    expect(screen.getByTestId('form-body')).toBeTruthy();
  });
});
