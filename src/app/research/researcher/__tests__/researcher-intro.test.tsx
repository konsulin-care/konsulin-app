import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ResearcherIntro, { ResearcherSectionHeading } from '../researcher-intro';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

describe('ResearcherIntro', () => {
  it('renders the intro sentence as muted lead copy, not a heading', () => {
    render(<ResearcherIntro />);

    expect(screen.queryAllByRole('heading', { level: 1 })).toHaveLength(0);
    expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0);
    const intro = screen.getByTestId('researcher-intro-title');
    expect(intro.tagName).toBe('P');
    expect(intro).toHaveClass('text-lead-copy', 'text-muted-foreground');
    expect(intro).toHaveTextContent(
      'Your studies. People give you their answers. This page keeps track of what you owe them back.'
    );
  });
});

describe('ResearcherSectionHeading', () => {
  it('renders the get-started heading as section 01', () => {
    render(<ResearcherSectionHeading kind='get-started' />);

    expect(screen.getByText('Get started')).toBeInTheDocument();
    expect(screen.getByTestId('section-header-1')).toHaveTextContent(
      '01Get started'
    );
  });

  it('renders the at-a-glance heading as section 01', () => {
    render(<ResearcherSectionHeading kind='at-a-glance' />);

    expect(screen.getByText('At a glance')).toBeInTheDocument();
    expect(screen.getByTestId('section-header-1')).toHaveTextContent(
      '01At a glance'
    );
  });

  it('renders the your-studies heading with the count', () => {
    render(<ResearcherSectionHeading kind='your-studies' count={4} />);

    expect(screen.getByText('Your studies · 4')).toBeInTheDocument();
  });

  it('renders the given-back heading', () => {
    render(<ResearcherSectionHeading kind='given-back' />);

    expect(screen.getByText('What you have given back')).toBeInTheDocument();
  });
});
