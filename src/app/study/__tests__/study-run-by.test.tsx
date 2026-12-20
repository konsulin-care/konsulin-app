import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StudyRunBy } from '../study-run-by';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('StudyRunBy', () => {
  it('renders the heading, group, lead and collaborators with initials avatars', () => {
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

    const avatars = screen.getAllByTestId('run-by-avatar');
    expect(avatars).toHaveLength(3);
    expect(avatars.map(avatar => avatar.textContent)).toEqual([
      'DA',
      'BO',
      'DC'
    ]);

    const link = screen.getByRole('link', { name: 'Contact the researcher' });
    expect(link).toHaveAttribute('href', 'mailto:team@example.org');
    expect(screen.getByText('team@example.org')).toBeInTheDocument();

    const ethics = screen.getByText('Approval is being applied for');
    const badge = ethics.closest('[data-tone]');
    expect(badge).toHaveAttribute('data-tone', 'warning');
    expect(badge?.className).toContain('border-warning-deep/30');
    expect(badge?.className).toContain('bg-warning-tint');
    expect(badge?.className).toContain('text-warning-deep');
    expect(badge?.className).toContain('w-fit');
  });

  it('appends the reference only for approved ethics and shows not stated otherwise', () => {
    const { rerender } = render(
      <StudyRunBy
        collaborators={[]}
        ethics='approved'
        ethicsReference='REC-42'
      />
    );
    const approved = screen.getByText(
      'Approved by an ethics committee · REC-42'
    );
    expect(approved.closest('[data-tone]')).toHaveAttribute(
      'data-tone',
      'success'
    );
    expect(approved.closest('[data-tone]')?.className).toContain('bg-accent');
    expect(approved.closest('[data-tone]')?.className).toContain('w-fit');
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
    rerender(<StudyRunBy collaborators={[]} ethics='exempt' />);
    const exempt = screen.getByText('Exempt from review');
    expect(exempt.closest('[data-tone]')).toHaveAttribute(
      'data-tone',
      'neutral'
    );
    expect(exempt.closest('[data-tone]')?.className).toContain('bg-muted');
    expect(exempt.closest('[data-tone]')?.className).toContain('w-fit');
    rerender(<StudyRunBy collaborators={[]} ethics='not-stated' />);
    const notStated = screen.getByText('Not stated');
    expect(notStated.closest('[data-tone]')).toHaveAttribute(
      'data-tone',
      'neutral'
    );
  });

  it('copies the contact email and announces it', async () => {
    const writeText = vi
      .fn<(text: string) => Promise<void>>()
      .mockResolvedValue();
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
      writable: true
    });
    render(
      <StudyRunBy
        collaborators={[]}
        ethics='approved'
        contactEmail='team@example.org'
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Copy email' }));

    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith('team@example.org')
    );
    expect(screen.getByTestId('copy-email-status')).toHaveTextContent(
      'Email copied'
    );
  });

  it('labels organization collaborators apart from researcher collaborators', () => {
    render(
      <StudyRunBy
        lead='Dr A'
        organizationCollaborators={['Beta Org']}
        collaborators={['Dr C']}
        ethics='not-stated'
      />
    );

    const organizations = screen.getByText('Collaborating organizations');
    expect(organizations).toBeInTheDocument();
    expect(screen.getByText('Beta Org')).toBeInTheDocument();
    expect(screen.getByText('Collaborators')).toBeInTheDocument();
    expect(screen.getByText('Dr C')).toBeInTheDocument();

    const avatars = screen.getAllByTestId('run-by-avatar');
    expect(avatars.map(avatar => avatar.textContent)).toEqual([
      'DA',
      'BO',
      'DC'
    ]);
  });

  it('renders no organizations label without organization collaborators', () => {
    render(<StudyRunBy collaborators={['Dr C']} ethics='not-stated' />);

    expect(screen.queryByText('Collaborating organizations')).toBeNull();
    expect(screen.getByText('Collaborators')).toBeInTheDocument();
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
