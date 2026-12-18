import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { HomeSectionKind } from '../home-intro';
import HomeIntro, { HomeSectionHeading } from '../home-intro';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

describe('HomeIntro', () => {
  it('renders the editorial headline as an h2 and the platform sentence', () => {
    render(<HomeIntro />);

    expect(screen.queryAllByRole('heading', { level: 1 })).toHaveLength(0);
    const headings = screen.getAllByRole('heading', { level: 2 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent(
      'Take part in research. See what it finds.'
    );
    expect(
      screen.getByText(
        'Every study here runs on Konsulin under the same rules: your answers travel under a random ID, never your name, and you can stop at any time.'
      )
    ).toBeInTheDocument();
  });
});

describe('HomeSectionHeading', () => {
  it('renders the ordinal it is given, not one derived from the kind', () => {
    render(<HomeSectionHeading kind='up-next' number={2} />);

    expect(screen.getByTestId('section-header-2')).toHaveTextContent('02');
    expect(screen.getByText('Up next')).toBeInTheDocument();
  });

  it('renders the your studies heading with the count', () => {
    render(<HomeSectionHeading kind='your-studies' count={3} number={3} />);

    expect(screen.getByTestId('section-header-3')).toHaveTextContent('03');
    expect(screen.getByText('Your studies · 3')).toBeInTheDocument();
  });

  it('renders the open to join heading', () => {
    render(<HomeSectionHeading kind='open-to-join' number={1} />);

    expect(screen.getByTestId('section-header-1')).toHaveTextContent('01');
    expect(screen.getByText('Open to join')).toBeInTheDocument();
  });

  it('renders the learning heading', () => {
    render(<HomeSectionHeading kind='learning' number={4} />);

    expect(screen.getByTestId('section-header-4')).toHaveTextContent('04');
    expect(screen.getByText('What we are learning')).toBeInTheDocument();
  });

  it('renders the catalog label for every section kind', () => {
    const expectations: Array<{
      kind: HomeSectionKind;
      number: number;
      label: string;
    }> = [
      { kind: 'up-next', number: 1, label: 'Up next' },
      { kind: 'your-studies', number: 2, label: 'Your studies · 4' },
      { kind: 'open-to-join', number: 3, label: 'Open to join' },
      { kind: 'learning', number: 4, label: 'What we are learning' }
    ];

    expectations.forEach(({ kind, number, label }) => {
      render(<HomeSectionHeading kind={kind} number={number} count={4} />);

      expect(screen.getByText(label)).toBeInTheDocument();
    });
  });
});
