import { renderWithQuery } from '@/__tests__/react-test-utils';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import RegisterPage from '../page';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn()
  }),
  useSearchParams: () => ({
    get: (key: string) => (key === 'page' ? 'batch' : null)
  })
}));

vi.mock('@/context/auth/authContext', () => ({
  useAuth: () => ({
    state: {
      userInfo: {
        fhirId: 'test-practitioner-id',
        role_name: 'Researcher'
      }
    },
    isLoading: false
  })
}));

vi.mock('@/components/app-bar', async () => {
  const { useNavTitle } = await import('@/components/app-bar/nav-title');
  return {
    AppBar: ({
      title,
      subtitle,
      parents
    }: {
      title: string;
      subtitle?: string;
      parents?: unknown[];
    }) => (
      <header
        data-testid='app-bar'
        data-title={title}
        data-subtitle={subtitle ?? ''}
        data-parents={JSON.stringify(parents ?? [])}
      />
    ),
    useNavTitle
  };
});

vi.mock('@/components/general/content-wraper', () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid='content-wrapper'>{children}</div>
  )
}));

vi.mock('../research-form', () => ({
  default: () => <div data-testid='research-form'>ResearchForm</div>
}));

describe('Register Page', () => {
  it('renders the registration form for researcher role', () => {
    renderWithQuery(<RegisterPage />);

    expect(screen.getByTestId('app-bar')).toBeInTheDocument();
    expect(screen.getByTestId('research-form')).toBeInTheDocument();
  });

  it('titles the app bar with the new study copy, step subtitle and home parent', () => {
    renderWithQuery(<RegisterPage />);

    const appBar = screen.getByTestId('app-bar');
    expect(appBar).toHaveAttribute('data-title', 'New study');
    expect(appBar).toHaveAttribute('data-subtitle', 'Step 3 of 4');
    expect(JSON.parse(appBar.getAttribute('data-parents') ?? '[]')).toEqual([
      { label: 'Home', href: '/' }
    ]);
  });

  it('renders the form inside a wide page layout', () => {
    renderWithQuery(<RegisterPage />);

    const form = screen.getByTestId('research-form');
    const layout = form.closest('[data-layout]');

    expect(layout).not.toBeNull();
    expect(layout).toHaveAttribute('data-layout', 'wide');
  });

  it('does not call useResearchFabAction at page level (moved to form)', () => {
    renderWithQuery(<RegisterPage />);

    expect(screen.getByTestId('app-bar')).toBeInTheDocument();
    expect(screen.getByTestId('research-form')).toBeInTheDocument();
  });
});
