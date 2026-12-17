import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import StudiesPage from '../page';

let progressResult: {
  data: { studies: unknown[] } | undefined;
  isLoading: boolean;
  isError: boolean;
};

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  const base = createUseTranslationsMock();
  return {
    useTranslations: (namespace?: string) => {
      const t = base(namespace);
      return (key: string, values?: Record<string, string | number>) =>
        key === 'subtitle_studies'
          ? `${values?.count ?? 0} studies`
          : t(key, values);
    }
  };
});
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
vi.mock('@/context/auth/authContext', () => ({
  useAuth: () => ({ state: { userInfo: {} }, dispatch: vi.fn() })
}));
vi.mock('@/components/general/runtime-config-provider', () => ({
  useRuntimeConfig: () => ({ konsulinOrganizationId: '' })
}));
vi.mock('@/services/api/research', () => ({
  useResearchProgress: () => progressResult
}));
vi.mock('@/utils/fhir/research-catalogue-order', () => ({
  sortCatalogue: (studies: unknown[]) => studies
}));
vi.mock('../studies-view', () => ({
  default: () => <div data-testid='studies-view-stub' />
}));

describe('StudiesPage', () => {
  beforeEach(() => {
    progressResult = {
      data: { studies: [{ id: 's1' }, { id: 's2' }, { id: 's3' }] },
      isLoading: false,
      isError: false
    };
  });

  it('titles the app bar with the Browse studies sidebar label', () => {
    render(<StudiesPage />);
    expect(screen.getByTestId('app-bar')).toHaveAttribute(
      'data-title',
      'Browse studies'
    );
  });

  it('subtitles the app bar with the loaded study count', () => {
    render(<StudiesPage />);
    expect(screen.getByTestId('app-bar')).toHaveAttribute(
      'data-subtitle',
      '3 studies'
    );
  });

  it('omits the subtitle until the studies are loaded', () => {
    progressResult = { data: undefined, isLoading: true, isError: false };
    render(<StudiesPage />);
    expect(screen.getByTestId('app-bar')).toHaveAttribute('data-subtitle', '');
  });
});
