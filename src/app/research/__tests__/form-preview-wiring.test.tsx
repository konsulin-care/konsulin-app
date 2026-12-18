import { wrapper } from '@/__tests__/react-test-utils';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react';
import type { PlanDefinition, ResearchStudy } from 'fhir/r4';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import EditResearchForm from '../edit/research-form';
import ResearchForm from '../register/research-form';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('@tanstack/react-query', async importOriginal => {
  const actual = await importOriginal<typeof import('@tanstack/react-query')>();
  return { ...actual, useQuery: () => ({ data: [] }) };
});

const nav = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  search: 'page=title'
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: nav.push, replace: nav.replace }),
  usePathname: () => '/research/register',
  useSearchParams: () => new URLSearchParams(nav.search)
}));

vi.mock('@/context/auth/authContext', () => ({
  useAuth: () => ({
    state: {
      userInfo: {
        fhirId: 'practitioner-1',
        organizationId: 'organization-1',
        fullname: 'Dr. Sari'
      }
    }
  })
}));

vi.mock('@/services/api/organization', () => ({
  useOrganizationName: () => ({ data: 'Klinik Sehat Jiwa' })
}));

vi.mock('@/components/shared/questionnaire-upload-drawer', () => ({
  default: () => null
}));

vi.mock('../research-form-fab-bridge', async () => {
  const { useResearchFormActions } =
    await import('../research-form-actions-context');
  return {
    ResearchFormFabBridge: function ResearchFormFabBridge() {
      const actions = useResearchFormActions();
      return (
        <button type='button' onClick={actions.onAdvance}>
          Advance
        </button>
      );
    }
  };
});

const STUDY: ResearchStudy = {
  resourceType: 'ResearchStudy',
  id: 'study-1',
  title: 'Sleep and mood',
  status: 'active'
};

const PLAN: PlanDefinition = {
  resourceType: 'PlanDefinition',
  id: 'plan-1',
  status: 'active',
  effectivePeriod: { start: '2026-01-01', end: '2026-01-31' },
  action: [{ definitionCanonical: 'Questionnaire/phq2' }]
};

const STORAGE_KEY = 'research-form-practitioner-1';

/**
 * Store a draft with a title so non-title register pages keep rendering.
 * @param search - the page query to render
 */
function seedRegisterDraft(search: string): void {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      title: 'Sleep and mood',
      batches: [
        {
          startDate: '2026-01-01',
          endDate: '2026-01-31',
          questionnaireIds: ['Questionnaire/phq2']
        }
      ]
    })
  );
  nav.search = search;
}

describe('research form preview wiring', () => {
  beforeEach(() => {
    localStorage.clear();
    nav.push.mockClear();
    nav.replace.mockClear();
    nav.search = 'page=title';
  });

  it('renders the preview inside the live-preview aside on the register title, questionnaire or batch page', () => {
    for (const search of ['page=title', 'page=questionnaire', 'page=batch']) {
      seedRegisterDraft(search);
      render(<ResearchForm />, { wrapper });

      const aside = screen.getByTestId('live-preview');
      expect(
        within(aside).getByRole('heading', { name: 'Sleep and mood' })
      ).toBeTruthy();
      expect(screen.queryByTestId('review-preview')).toBeNull();
      cleanup();
    }
  });

  it('renders the preview inside the live-preview aside on the edit title, questionnaire or batch page', () => {
    for (const search of [
      'id=study-1&page=title',
      'id=study-1&page=questionnaire',
      'id=study-1&page=batch'
    ]) {
      nav.search = search;
      render(<EditResearchForm study={STUDY} planDefinitions={[PLAN]} />, {
        wrapper
      });

      const aside = screen.getByTestId('live-preview');
      expect(
        within(aside).getByRole('heading', { name: 'Sleep and mood' })
      ).toBeTruthy();
      expect(screen.queryByTestId('review-preview')).toBeNull();
      cleanup();
    }
  });

  it('renders the step title with the section title token on register and edit forms', () => {
    seedRegisterDraft('page=title');
    render(<ResearchForm />, { wrapper });
    const registerTitle = screen.getByRole('heading', {
      name: 'Register New Research'
    });
    expect(registerTitle).toHaveClass('text-section-title');
    expect(registerTitle).not.toHaveClass('text-lg', 'font-bold');
    cleanup();

    nav.search = 'id=study-1&page=title';
    render(<EditResearchForm study={STUDY} planDefinitions={[PLAN]} />, {
      wrapper
    });
    const editTitle = screen.getByRole('heading', { name: 'Edit Research' });
    expect(editTitle).toHaveClass('text-section-title');
    expect(editTitle).not.toHaveClass('text-lg', 'font-bold');
  });

  it('renders the review checklist and preview on the register review page', () => {
    seedRegisterDraft('page=review');

    render(<ResearchForm />, { wrapper });

    expect(screen.getByTestId('review-step')).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Check before saving' })
    ).toBeTruthy();
    const preview = screen.getByTestId('review-preview');
    expect(
      within(preview).getByRole('heading', { name: 'What people will see' })
    ).toBeTruthy();
    expect(
      within(preview).getByRole('heading', { name: 'Sleep and mood' })
    ).toBeTruthy();
    expect(screen.queryByTestId('live-preview')).toBeNull();
  });

  it('renders the review checklist and preview on the edit review page', () => {
    nav.search = 'id=study-1&page=review';

    render(<EditResearchForm study={STUDY} planDefinitions={[PLAN]} />, {
      wrapper
    });

    expect(screen.getByTestId('review-step')).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Check before saving' })
    ).toBeTruthy();
    const preview = screen.getByTestId('review-preview');
    expect(
      within(preview).getByRole('heading', { name: 'What people will see' })
    ).toBeTruthy();
    expect(
      within(preview).getByRole('heading', { name: 'Sleep and mood' })
    ).toBeTruthy();
    expect(screen.queryByTestId('live-preview')).toBeNull();
  });

  it('advances from the register batch page to the review page', async () => {
    seedRegisterDraft('page=batch');

    render(<ResearchForm />, { wrapper });
    fireEvent.click(screen.getByRole('button', { name: 'Advance' }));

    await waitFor(() => {
      expect(nav.push).toHaveBeenCalledWith('/research/register?page=review');
    });
  });

  it('advances from the edit batch page to the review page', async () => {
    nav.search = 'id=study-1&page=batch';

    render(<EditResearchForm study={STUDY} planDefinitions={[PLAN]} />, {
      wrapper
    });
    fireEvent.click(screen.getByRole('button', { name: 'Advance' }));

    await waitFor(() => {
      expect(nav.push).toHaveBeenCalledWith(
        '/research/edit?id=study-1&page=review'
      );
    });
  });
});
