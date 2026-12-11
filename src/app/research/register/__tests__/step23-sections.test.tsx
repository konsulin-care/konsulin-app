import {
  MOCK_BATCH,
  MOCK_FIELD,
  MOCK_QUESTIONNAIRES,
  renderWithQuery
} from '@/__tests__/react-test-utils';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Step2, Step3 } from '../research-form-steps';

vi.mock('@/i18n', async () =>
  (await import('@/__tests__/mocks/i18n-mock')).i18nMockFactory()
);

vi.mock('@/context/auth/authContext', async () => ({
  ...(await import('@/__tests__/mocks/research-form')).researcherAuthMock
}));

vi.mock('next/navigation', async () => ({
  ...(await import('@/__tests__/mocks/research-form')).researchRouterMock
}));

describe('Step2 and Step3 titled sections', () => {
  it('renders the questionnaire page as a titled section with its hint', () => {
    renderWithQuery(
      <Step2
        libraryOptions={MOCK_QUESTIONNAIRES}
        selectedIds={[]}
        onSelect={vi.fn()}
        onOpenUploadDrawer={vi.fn()}
      />
    );

    expect(
      screen.getByRole('heading', { level: 2, name: 'Questionnaire Selection' })
    ).toBeInTheDocument();
    expect(
      screen.getByText('Pick what participants will answer.')
    ).toBeInTheDocument();
  });

  it('renders the schedule page as a titled section with its hint', () => {
    renderWithQuery(
      <Step3
        fields={[MOCK_FIELD]}
        errors={{}}
        batches={[MOCK_BATCH]}
        setValue={vi.fn()}
        onAddBatch={vi.fn()}
        onRemoveBatch={vi.fn()}
      />
    );

    expect(
      screen.getByRole('heading', { level: 2, name: 'Batch Configuration' })
    ).toBeInTheDocument();
    expect(
      screen.getByText('Set when each batch opens and closes.')
    ).toBeInTheDocument();
  });
});
