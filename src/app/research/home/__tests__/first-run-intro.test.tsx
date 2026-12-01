import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import FirstRunIntro from '../first-run-intro';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

describe('FirstRunIntro', () => {
  it('renders the first-run body copy inside the card', () => {
    render(<FirstRunIntro />);

    expect(screen.getByTestId('home-first-run')).toHaveTextContent(
      'You have not joined a study yet. Pick one below. Most take a few minutes, and you see your own result as soon as you finish.'
    );
  });

  it('links to the catalogue with the link button variant', () => {
    render(<FirstRunIntro />);

    const link = screen.getByRole('link', { name: 'Browse studies' });
    expect(link).toHaveAttribute('href', '/studies');
    expect(link.className).toContain('text-turquoise-deep');
    expect(link.className).not.toContain('bg-secondary');
  });
});
