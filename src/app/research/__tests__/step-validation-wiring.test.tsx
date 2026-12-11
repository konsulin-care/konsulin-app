import { wrapper } from '@/__tests__/react-test-utils';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { PlanDefinition, ResearchStudy } from 'fhir/r4';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import EditResearchForm from '../edit/research-form';
import ResearchForm from '../register/research-form';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  const useBaseTranslations = createUseTranslationsMock();
  return {
    useTranslations: (namespace?: string) => {
      const translate = useBaseTranslations(namespace);
      return (key: string, values?: Record<string, string | number>) => {
        try {
          return translate(key, values);
        } catch {
          // The validation wiring test only asserts the title message; other
          // step errors may carry keys the catalog has not translated yet.
          return key;
        }
      };
    }
  };
});

vi.mock('@tanstack/react-query', async importOriginal => {
  const actual = await importOriginal<typeof import('@tanstack/react-query')>();
  return { ...actual, useQuery: () => ({ data: [] }) };
});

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

vi.mock('@/services/api/researcher-roles', () => ({
  useResearcherRoles: () => ({ data: [] })
}));

vi.mock('@/components/shared/questionnaire-upload-drawer', () => ({
  default: () => null
}));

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

vi.mock('../research-form-fab-bridge', async () => {
  const { useResearchFormActions } =
    await import('../research-form-actions-context');
  return {
    ResearchFormFabBridge: function ResearchFormFabBridge() {
      const actions = useResearchFormActions();
      const labels = { next: 'Next', submit: 'Update study' };
      return (
        <>
          <button type='button' onClick={actions.onAdvance}>
            {labels.next}
          </button>
          <button type='button' onClick={actions.onSubmit}>
            {labels.submit}
          </button>
        </>
      );
    }
  };
});

const EMPTY_TITLE_STUDY: ResearchStudy = {
  resourceType: 'ResearchStudy',
  id: 'study-1',
  title: '',
  status: 'active'
};

const PLAN: PlanDefinition = {
  resourceType: 'PlanDefinition',
  id: 'plan-1',
  status: 'active',
  effectivePeriod: { start: '2026-01-01', end: '2026-01-31' },
  action: [{ definitionCanonical: 'Questionnaire/phq2' }]
};

describe('step validation wiring', () => {
  beforeEach(() => {
    localStorage.clear();
    nav.push.mockClear();
    nav.replace.mockClear();
    nav.search = 'page=title';
  });

  it('stays on the register title page, shows the error and focuses the empty title', async () => {
    render(<ResearchForm />, { wrapper });

    const title = screen.getByLabelText('Title');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    expect(await screen.findByText('Title is required')).toBeInTheDocument();
    await waitFor(() => expect(title).toHaveFocus());
    expect(nav.push).not.toHaveBeenCalled();
  });

  it('navigates the edit form to the title page when submitting with an empty title', async () => {
    nav.search = 'id=study-1&page=review';

    render(
      <EditResearchForm study={EMPTY_TITLE_STUDY} planDefinitions={[PLAN]} />,
      { wrapper }
    );

    fireEvent.click(screen.getByRole('button', { name: 'Update study' }));

    await waitFor(() =>
      expect(nav.push).toHaveBeenCalledWith(
        '/research/edit?id=study-1&page=title'
      )
    );
  });
});
