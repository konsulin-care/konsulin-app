import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { StudyRunBy } from '../study-run-by';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

describe('StudyRunBy', () => {
  it('renders the heading with group, lead, collaborators and mailto contact', () => {
    render(
      <StudyRunBy
        group='Alpha Lab'
        lead='Dr A'
        collaborators={['Beta Org', 'Dr C']}
        ethics='applying'
        contactEmail='team@example.org'
      />
    );
    expect(
      screen.getByRole('heading', { name: 'Who runs this study' })
    ).toBeInTheDocument();
    expect(screen.getByText('Alpha Lab')).toBeInTheDocument();
    expect(screen.getByText('Dr A')).toBeInTheDocument();
    expect(screen.getByText('Beta Org')).toBeInTheDocument();
    expect(screen.getByText('Dr C')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'team@example.org' });
    expect(link).toHaveAttribute('href', 'mailto:team@example.org');
  });

  it('appends the reference only for approved ethics and shows not stated otherwise', () => {
    const { rerender } = render(
      <StudyRunBy
        collaborators={[]}
        ethics='approved'
        ethicsReference='REC-42'
      />
    );
    expect(
      screen.getByText('Approved by an ethics committee · REC-42')
    ).toBeInTheDocument();
    rerender(
      <StudyRunBy
        collaborators={[]}
        ethics='approved'
        ethicsReference={undefined}
      />
    );
    expect(
      screen.getByText('Approved by an ethics committee')
    ).toBeInTheDocument();
    rerender(<StudyRunBy collaborators={[]} ethics='not-stated' />);
    expect(screen.getByText('Not stated')).toBeInTheDocument();
  });

  it('does not render the platform sentence', () => {
    render(
      <StudyRunBy
        group='Alpha Lab'
        collaborators={[]}
        ethics='not-stated'
        contactEmail='team@example.org'
      />
    );
    expect(screen.queryByText(/Hosted on Konsulin/)).not.toBeInTheDocument();
    expect(screen.queryByText(/random ID/)).not.toBeInTheDocument();
  });

  it('renders the goal slot above the facts when given', () => {
    render(
      <StudyRunBy
        collaborators={[]}
        ethics='exempt'
        goal={<div data-testid='goal' />}
      />
    );
    const goal = screen.getByTestId('goal');
    const heading = screen.getByRole('heading', {
      name: 'Who runs this study'
    });
    expect(
      goal.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });
});
