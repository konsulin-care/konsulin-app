import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockReplace = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace })
}));

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('@/components/app-bar', async () => {
  const { useNavTitle } = await import('@/components/app-bar/nav-title');
  return {
    AppBar: ({
      title,
      subtitle,
      parents
    }: {
      title?: string;
      subtitle?: string;
      parents?: readonly { label?: string; href: string }[];
    }) => (
      <header
        data-testid='app-bar'
        data-title={title}
        data-subtitle={subtitle ?? ''}
        data-parents={JSON.stringify(parents ?? [])}
      />
    ),
    PageHeading: ({ children }: { children: React.ReactNode }) => (
      <h1>{children}</h1>
    ),
    useNavTitle
  };
});

vi.mock('@/context/auth/authContext', () => ({
  useAuth: () => ({
    state: { userInfo: { role_name: 'Patient' } },
    dispatch: vi.fn()
  })
}));

const savedResult = {
  complaintId: 'anxiety-stress',
  complaintLabel: 'Anxiety',
  specialty: '103T00000X',
  serviceTypeCode: 'service',
  icfDomain: 'mental',
  redFlag: false
};

vi.mock('@/context/recommendationContext', () => ({
  useRecommendationResult: () => ({
    result: savedResult,
    setResult: vi.fn()
  })
}));

vi.mock('@/services/recommendations', () => ({
  useRecommendations: () => ({
    data: { recommendations: [] },
    isLoading: false,
    isError: false,
    refetch: vi.fn()
  })
}));

vi.mock('@/utils/recommendation-interview', () => ({
  buildRecommendationParams: () => ({ specialty: '103T00000X' }),
  readLastInterviewResult: async () => null
}));

vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() })
}));

vi.mock('@/components/screening-drawer', () => ({
  default: () => null
}));

import RecommendationPage from '../page';

describe('RecommendationPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the title as a PageHeading h1 and keeps the specialty subtitle on AppBar', async () => {
    render(<RecommendationPage />);
    const appBar = await screen.findByTestId('app-bar');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Recommendations for You' })
    ).toBeInTheDocument();
    expect(appBar).toHaveAttribute('data-subtitle', 'Psychologist');
    expect(appBar).not.toHaveAttribute('data-title');
  });

  it('sets a single Home parent linking to /', async () => {
    render(<RecommendationPage />);
    const appBar = await screen.findByTestId('app-bar');
    expect(JSON.parse(appBar.getAttribute('data-parents') ?? '[]')).toEqual([
      { label: 'Home', href: '/' }
    ]);
  });
});
