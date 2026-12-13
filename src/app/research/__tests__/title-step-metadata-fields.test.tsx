import type { StudyMetadataFormValues } from '@/app/research/study-metadata-schema';
import { TitleStepMetadataFields } from '@/app/research/title-step-metadata-fields';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useForm, useWatch } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

const GROUP_NAME = 'Klinik Sehat Jiwa';

/** Renders the metadata fields with a live view of the form values. */
function Harness() {
  const { register, control } = useForm<StudyMetadataFormValues>({
    defaultValues: {
      researchQuestion: '',
      extraQuestions: [],
      ethicsStatus: 'applying',
      sharesFindings: false
    }
  });
  const values = useWatch({ control });

  return (
    <>
      <TitleStepMetadataFields
        groupName={GROUP_NAME}
        register={register}
        control={control}
        errors={{}}
      />
      <output data-testid='form-values'>{JSON.stringify(values)}</output>
    </>
  );
}

/** Reads the live form values rendered by the harness. */
function formValues(): StudyMetadataFormValues {
  const text = screen.getByTestId('form-values').textContent ?? '{}';
  return JSON.parse(text) as StudyMetadataFormValues;
}

describe('TitleStepMetadataFields', () => {
  it('shows the organization name as static text, not a research group input', () => {
    render(<Harness />);

    expect(
      screen.queryByRole('textbox', { name: 'Research group' })
    ).toBeNull();
    expect(screen.getByText(GROUP_NAME)).toBeInTheDocument();
  });

  it('renders ethics as option cards and reveals the reference when approved', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(3);
    for (const radio of radios) {
      expect(radio.closest('label')).toHaveClass('min-h-11');
    }

    expect(screen.queryByLabelText('Approval reference (optional)')).toBeNull();

    await user.click(
      screen.getByRole('radio', { name: 'Approved by an ethics committee' })
    );

    const reference = screen.getByLabelText('Approval reference (optional)');
    await user.type(reference, 'EC-42');
    expect(formValues().ethicsReference).toBe('EC-42');

    await user.click(screen.getByRole('radio', { name: 'Exempt from review' }));
    expect(screen.queryByLabelText('Approval reference (optional)')).toBeNull();
  });

  it('links the hint elements through aria-describedby and tags who can join optional', () => {
    render(<Harness />);

    const question = screen.getByLabelText('Research question');
    const questionHint = document.getElementById(
      question.getAttribute('aria-describedby') ?? ''
    );
    expect(questionHint).toHaveTextContent('One sentence, in everyday words.');

    const who = screen.getByLabelText('Who can join');
    const whoHint = document.getElementById(
      who.getAttribute('aria-describedby') ?? ''
    );
    expect(whoHint).toHaveTextContent('For example: adults aged 18 and over');
    expect(screen.getByText('Optional')).toBeInTheDocument();
  });

  it('updates the form values for who can join and the findings checkbox', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.type(screen.getByLabelText('Who can join'), 'Adults 18+');
    expect(formValues().whoCanJoin).toBe('Adults 18+');

    const findings = screen.getByRole('checkbox', {
      name: 'I will share the findings with participants in everyday language'
    });
    await user.click(findings);
    expect(formValues().sharesFindings).toBe(true);
  });

  it('appends an extra question input and removes it again', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    expect(screen.queryByLabelText('Question 2')).toBeNull();

    await user.click(
      screen.getByRole('button', { name: 'Add another question' })
    );
    await user.type(screen.getByLabelText('Question 2'), 'How long?');
    expect(formValues().extraQuestions).toEqual([{ value: 'How long?' }]);

    await user.click(screen.getByRole('button', { name: 'Remove question 2' }));
    expect(screen.queryByLabelText('Question 2')).toBeNull();
    expect(formValues().extraQuestions).toEqual([]);
  });

  it('numbers further extra questions from 3 upwards', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    const add = screen.getByRole('button', { name: 'Add another question' });
    await user.click(add);
    await user.click(add);

    expect(screen.getByLabelText('Question 2')).toBeInTheDocument();
    expect(screen.getByLabelText('Question 3')).toBeInTheDocument();
  });

  it('hides the add-question button once four extra questions exist', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    const add = screen.getByRole('button', { name: 'Add another question' });
    for (let index = 0; index < 4; index += 1) {
      await user.click(add);
    }

    expect(formValues().extraQuestions).toHaveLength(4);
    expect(
      screen.queryByRole('button', { name: 'Add another question' })
    ).toBeNull();
  });
});
