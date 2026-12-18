import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AssessmentsError from '../assessments/error';
import Notfound from '../not-found';
import Unauthorized from '../unauthorized/page';
import Offline from '../~offline/page';

const { mockPush, mockBack } = vi.hoisted(() => ({
  mockPush: vi.fn(),
  mockBack: vi.fn()
}));

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack })
}));

vi.mock('next/image', async () => {
  const { createNextImageMock } = await import('@/__tests__/mocks/next-image');
  return createNextImageMock();
});

beforeEach(() => {
  mockPush.mockReset();
  mockBack.mockReset();
});

function expectStandardStateScreen(expected: {
  actionLabel: string;
  illustrationSrc?: string;
}) {
  const heading = screen.getByRole('heading');
  expect(heading).toHaveClass('text-page-title');
  expect(heading).not.toHaveClass('text-2xl');
  expect(heading).not.toHaveClass('font-semibold');
  expect(heading).not.toHaveClass('font-mono');

  const action = screen.getByRole('button', { name: expected.actionLabel });
  expect(action).toHaveClass('h-11');
  expect(action).not.toHaveClass('text-2xl');
  expect(action).not.toHaveClass('font-mono');
  expect(action).not.toHaveClass('underline');

  const actionText = screen.getByText(expected.actionLabel);
  expect(actionText).not.toHaveClass('text-2xl');
  expect(actionText).not.toHaveClass('font-mono');
  expect(actionText).not.toHaveClass('underline');

  if (expected.illustrationSrc) {
    const image = screen.getByTestId('next-image');
    expect(image).toHaveAttribute('src', expected.illustrationSrc);
    expect(image).not.toHaveClass('animate-spin');
    expect(image).not.toHaveClass('animate-pulse');
  }
}

describe('full-page state screens', () => {
  it('renders the 401 unauthorized page with the standard state treatment', () => {
    render(<Unauthorized />);
    expectStandardStateScreen({
      actionLabel: 'Go to Home Page',
      illustrationSrc: '/images/Fast-Internet.svg'
    });
  });

  it('renders the offline page with the standard state treatment', () => {
    render(<Offline />);
    expectStandardStateScreen({
      actionLabel: 'Retry',
      illustrationSrc: '/images/Loading-Time.svg'
    });
  });

  it('renders the 404 not-found page with the standard state treatment', () => {
    render(<Notfound />);
    expectStandardStateScreen({
      actionLabel: 'Go to Home Page',
      illustrationSrc: '/images/Fast-Internet.svg'
    });
  });

  it('renders the assessments error page with the standard state treatment', () => {
    render(<AssessmentsError error={new Error('Boom')} reset={vi.fn()} />);
    expectStandardStateScreen({ actionLabel: 'Try again' });
  });
});
