import { renderWithQuery } from '@/__tests__/react-test-utils';
import { screen } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';
import type { FormData } from '../research-form';
import { Step1, TitleStepMetadataProvider } from '../research-form-steps';

vi.mock('@/i18n', async () =>
  (await import('@/__tests__/mocks/i18n-mock')).i18nMockFactory()
);

const GROUP_NAME = 'Klinik Sehat Jiwa';

/** Renders Step1 with the metadata provider backed by a live form. */
function Harness() {
  const { register, control } = useForm<FormData>({
    defaultValues: {
      title: '',
      description: '',
      researchQuestion: '',
      ethicsStatus: 'applying',
      sharesFindings: false,
      collaboratorRoleIds: [],
      collaboratorOrganizationIds: [],
      newOrganizations: []
    }
  });

  return (
    <TitleStepMetadataProvider
      value={{ groupName: GROUP_NAME, control, researcherRoles: [] }}
    >
      <Step1 register={register} errors={{}} />
    </TitleStepMetadataProvider>
  );
}

describe('Step1 - titled sections', () => {
  it('renders the sections in the agreed order', () => {
    renderWithQuery(<Harness />);

    const headings = screen
      .getAllByRole('heading', { level: 2 })
      .map(heading => heading.textContent);

    expect(headings).toEqual([
      'About the study',
      'Participants',
      'Ethics & transparency',
      'Team'
    ]);
  });

  it('renders the research question before the description in About the study', () => {
    renderWithQuery(<Harness />);

    const question = screen.getByLabelText('Research question');
    const description = screen.getByLabelText('Description');

    expect(
      question.compareDocumentPosition(description) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('shows the research group as static text, not an input', () => {
    renderWithQuery(<Harness />);

    expect(screen.getByText(GROUP_NAME)).toBeInTheDocument();
    expect(
      screen.queryByRole('textbox', { name: 'Research group' })
    ).toBeNull();
  });
});
