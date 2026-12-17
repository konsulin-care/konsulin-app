import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import TrustStrip from '../trust-strip';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

const TITLES = [
  'A random ID, not your name',
  'You stay in control',
  'Never sold',
  'Open platform'
];

const BODIES = [
  'Researchers never see who you are.',
  'Review your data, withdraw or delete it at any time.',
  'Data is collected for research and nothing else.',
  'The code is public at github.com/konsulin-care'
];

describe('TrustStrip', () => {
  it('renders the heading and four trust points with icons', () => {
    const { container } = render(<TrustStrip />);

    expect(
      screen.getByRole('heading', { name: 'True for every study on Konsulin' })
    ).toBeInTheDocument();
    expect(screen.getAllByRole('term').map(term => term.textContent)).toEqual(
      TITLES
    );
    expect(
      screen.getAllByRole('definition').map(desc => desc.textContent)
    ).toEqual(BODIES);

    const icons = container.querySelectorAll('svg[aria-hidden="true"]');
    expect(icons).toHaveLength(4);
  });

  it('renders the help link alone in a hairline footer row of a paper band', () => {
    render(<TrustStrip />);

    const section = screen.getByTestId('trust-strip');
    expect(section.className).toContain('border-t');
    expect(section.className).not.toContain('bg-card');

    const help = screen.getByTestId('trust-strip-help');
    expect(help).toHaveAttribute('href', 'https://konsulin.care/faq/#bantuan');
    expect(help.textContent).toBe(
      'If things feel heavy right now, find help here'
    );
    expect(help.parentElement?.className).toContain('border-t');
    expect(help.parentElement?.children).toHaveLength(1);
  });

  it('links the open-platform repository', () => {
    render(<TrustStrip />);

    expect(
      screen.getByRole('link', { name: 'github.com/konsulin-care' })
    ).toHaveAttribute('href', 'https://github.com/konsulin-care');
  });
});
