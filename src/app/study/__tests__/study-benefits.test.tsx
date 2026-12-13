import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import StudyBenefits from '../study-benefits';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

describe('StudyBenefits', () => {
  it('renders each item as a card with its benefit title and one-line body', () => {
    render(<StudyBenefits items={['personal', 'comparison', 'findings']} />);

    const cases = [
      {
        key: 'personal',
        title: 'See your results right away',
        body: 'Your score appears as soon as you finish.'
      },
      {
        key: 'comparison',
        title: 'Track how you change',
        body: 'Compare your scores from batch to batch.'
      },
      {
        key: 'findings',
        title: 'Learn what was found',
        body: 'Researchers share the findings in plain language.'
      }
    ];

    for (const item of cases) {
      const card = screen.getByTestId(`benefit-card-${item.key}`);
      expect(card).toHaveTextContent(item.title);
      expect(card).toHaveTextContent(item.body);
      expect(card.className).toContain('rounded-lg');
      expect(card.className).toContain('border');
    }
  });

  it('shows only the requested items in order', () => {
    render(<StudyBenefits items={['findings', 'personal']} />);
    const cards = screen.getAllByTestId(/^benefit-card-/);
    expect(cards).toHaveLength(2);
    expect(cards[0].getAttribute('data-testid')).toBe('benefit-card-findings');
    expect(cards[1].getAttribute('data-testid')).toBe('benefit-card-personal');
  });

  it('is headed with the why-take-part heading', () => {
    render(<StudyBenefits items={['personal']} />);
    expect(
      screen.getByRole('heading', { name: 'Why take part' })
    ).toBeInTheDocument();
  });

  it('shows the anonymous badge under the cards', () => {
    render(<StudyBenefits items={['personal', 'findings']} />);
    expect(
      screen.getByText('Anonymous · stored under a random ID')
    ).toBeInTheDocument();
    const lastCard = screen.getByTestId('benefit-card-findings');
    const badge = screen.getByTestId('benefit-anonymous-badge');
    expect(
      lastCard.compareDocumentPosition(badge) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('renders nothing without items', () => {
    const { container } = render(<StudyBenefits items={[]} />);
    expect(container.textContent).toBe('');
  });
});
