import { render, screen } from '@testing-library/react';
import type { ResearchStudy } from 'fhir/r4';
import { describe, expect, it, vi } from 'vitest';
import { StudySideFacts } from '../study-side-facts';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('@/app/research/collective-goal', () => ({
  CollectiveGoal: () => <div data-testid='goal' />
}));

let collaboratorNames: {
  reference: string;
  kind: string;
  name: string | null;
}[] = [];

vi.mock('@/services/api/study-parties', () => ({
  useStudyCollaboratorNames: () => ({ data: collaboratorNames })
}));

const STUDY: ResearchStudy = {
  resourceType: 'ResearchStudy',
  id: 's1',
  status: 'active'
};

describe('StudySideFacts', () => {
  it('shows the exact ethics label for its code and Not stated when absent', () => {
    const { rerender } = render(
      <StudySideFacts study={STUDY} isPatient ethics='approved' />
    );
    expect(
      screen.getByText('Approved by an ethics committee')
    ).toBeInTheDocument();
    rerender(<StudySideFacts study={STUDY} isPatient />);
    expect(screen.getByText('Not stated')).toBeInTheDocument();
  });

  it('renders the collective goal for guests and patients', () => {
    const { rerender } = render(<StudySideFacts study={STUDY} isPatient />);
    expect(screen.getByTestId('goal')).toBeInTheDocument();
    rerender(<StudySideFacts study={STUDY} isPatient={false} isGuest />);
    expect(screen.getByTestId('goal')).toBeInTheDocument();
    rerender(<StudySideFacts study={STUDY} isPatient={false} />);
    expect(screen.queryByTestId('goal')).toBeNull();
  });

  it('lists each collaborator resolved name', () => {
    collaboratorNames = [
      {
        reference: 'Organization/o1',
        kind: 'organization',
        name: 'Alpha Lab'
      },
      {
        reference: 'PractitionerRole/r1',
        kind: 'researcher',
        name: 'Dr Beta'
      }
    ];
    render(<StudySideFacts study={STUDY} isPatient={false} />);
    expect(screen.getByText('Alpha Lab')).toBeInTheDocument();
    expect(screen.getByText('Dr Beta')).toBeInTheDocument();
  });

  it('renders no collaborators fact without collaborators', () => {
    collaboratorNames = [];
    render(<StudySideFacts study={STUDY} isPatient={false} />);
    expect(screen.queryByText('Collaborators')).toBeNull();
  });

  it('falls back to Konsulin and always shows the platform line', () => {
    render(<StudySideFacts study={STUDY} isPatient={false} />);
    expect(screen.getByText('Konsulin')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Hosted on Konsulin. Answers travel under a random ID, never your name.'
      )
    ).toBeInTheDocument();
  });
});
