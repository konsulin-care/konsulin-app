import { wrapper } from '@/__tests__/react-test-utils';
import type { QuestionnaireOption } from '@/app/research/shared';
import type { StudyFormPreviewValues } from '@/app/research/study-form-preview';
import StudyFormPreview from '@/app/research/study-form-preview';
import { getAPI } from '@/services/api';
import { fetchDirectory } from '@/services/api/directory';
import type { StudyPartyDirectory } from '@/utils/fhir/study-party-names';
import { formatBatchDate } from '@/utils/format-batch-date';
import { render, screen, within } from '@testing-library/react';
import type { AxiosInstance } from 'axios';
import { addDays, format } from 'date-fns';
import type {
  Organization,
  Practitioner,
  PractitionerRole,
  Resource
} from 'fhir/r4';
import { useForm } from 'react-hook-form';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('@/services/api', () => ({ getAPI: vi.fn() }));

vi.mock('@/services/api/directory', () => ({ fetchDirectory: vi.fn() }));

const QUESTIONNAIRES: QuestionnaireOption[] = [
  { code: 'phq2', name: 'PHQ-2', duration: 8, category: null },
  {
    code: 'big-five-inventory',
    name: 'Big Five Inventory',
    duration: 15,
    category: null
  }
];

const DURATIONS: Record<string, number | undefined> = {
  phq2: 8,
  'big-five-inventory': 15
};

const SPONSOR_ID = 'org-sponsor';
const COLLABORATOR_ID = 'org-collab';
const PENDING_ORG_KEY = 'new:clinic';
const ROLE_ID = 'role-1';

/** Formats a date offset from today as local yyyy-mm-dd. */
function dayOffset(days: number): string {
  return format(addDays(new Date(), days), 'yyyy-MM-dd');
}

/** Dates of the open first batch and the upcoming second batch. */
const FIRST_START = dayOffset(-10);
const FIRST_END = dayOffset(10);
const SECOND_START = dayOffset(20);
const SECOND_END = dayOffset(30);

/** Directory resources resolved for the stored party ids of the draft. */
const DIRECTORY_RESOURCES: Array<
  Organization | PractitionerRole | Practitioner
> = [
  { resourceType: 'Organization', id: SPONSOR_ID, name: 'Klinik Sponsor' },
  { resourceType: 'Organization', id: COLLABORATOR_ID, name: 'Beta Org' },
  {
    resourceType: 'PractitionerRole',
    id: ROLE_ID,
    practitioner: { reference: 'Practitioner/prac-1' }
  },
  {
    resourceType: 'Practitioner',
    id: 'prac-1',
    name: [{ given: ['Rina'], family: 'Wijaya' }]
  }
];

/** Directory keyed by `Type/id`, as the lookup returns it. */
const DIRECTORY: StudyPartyDirectory = new Map(
  DIRECTORY_RESOURCES.map(resource => [
    `${resource.resourceType}/${resource.id}`,
    resource as Resource
  ])
);

/** Live form values of a filled draft. */
const FORM_VALUES: StudyFormPreviewValues = {
  title: 'Sleep and mood',
  researchQuestion: 'How does sleep affect your mood?',
  description: 'A short study about sleep.',
  whoCanJoin: 'Adults 18+',
  ethicsStatus: 'approved',
  ethicsReference: 'REC-42',
  sharesFindings: true,
  contactEmail: 'team@example.org',
  targetParticipants: 6,
  sponsorOrganizationId: SPONSOR_ID,
  collaboratorRoleIds: [ROLE_ID],
  collaboratorOrganizationIds: [COLLABORATOR_ID, PENDING_ORG_KEY],
  newOrganizations: [{ key: PENDING_ORG_KEY, name: 'Pending Clinic' }],
  batches: [
    {
      startDate: FIRST_START,
      endDate: FIRST_END,
      questionnaireIds: ['phq2']
    },
    {
      startDate: SECOND_START,
      endDate: SECOND_END,
      questionnaireIds: ['big-five-inventory']
    }
  ]
};

/**
 * Harness that renders the preview on top of a real form control.
 * @param values - live form values of the draft
 * @returns the preview element
 */
function Harness({ values }: Readonly<{ values: StudyFormPreviewValues }>) {
  const { control } = useForm<StudyFormPreviewValues>({
    defaultValues: values
  });
  return (
    <StudyFormPreview
      control={control}
      organizationName='Klinik Sehat Jiwa'
      leadName='Dr. Sari'
      durations={DURATIONS}
      questionnaireOptions={QUESTIONNAIRES}
    />
  );
}

/**
 * Renders the preview of a draft.
 * @param values - live form values of the draft
 */
async function renderPreview(values: StudyFormPreviewValues = FORM_VALUES) {
  render(<Harness values={values} />, { wrapper });
  await screen.findByText('Sleep and mood');
}

describe('StudyFormPreview', () => {
  beforeEach(() => {
    vi.mocked(getAPI).mockResolvedValue({} as AxiosInstance);
    vi.mocked(fetchDirectory).mockResolvedValue(DIRECTORY);
  });

  it('renders the shared study view with one schedule row per batch and the current batch questionnaires', async () => {
    await renderPreview();

    expect(
      screen.getByRole('heading', { level: 3, name: 'Sleep and mood' })
    ).toBeTruthy();
    expect(screen.getByText('How does sleep affect your mood?')).toBeTruthy();
    expect(screen.getByText('A short study about sleep.')).toBeTruthy();
    expect(screen.getByText('Adults 18+')).toBeTruthy();
    expect(screen.getByText('About 8 minutes')).toBeTruthy();
    expect(screen.getByText('Repeated, 2 rounds')).toBeTruthy();

    const first = screen.getByTestId('schedule-row-0');
    expect(first).toHaveTextContent(formatBatchDate(FIRST_START, 'id'));
    expect(first).toHaveTextContent(formatBatchDate(FIRST_END, 'id'));
    const second = screen.getByTestId('schedule-row-1');
    expect(second).toHaveTextContent(formatBatchDate(SECOND_START, 'id'));
    expect(second).toHaveTextContent(formatBatchDate(SECOND_END, 'id'));

    const answerHeading = screen.getByRole('heading', {
      name: 'What you will answer · Batch 1 of 2'
    });
    const answerSection = within(answerHeading.parentElement as HTMLElement);
    expect(answerSection.getByText('PHQ-2')).toBeTruthy();
    expect(answerSection.getByText('8 min')).toBeTruthy();
    expect(answerSection.queryByText('Big Five Inventory')).toBeNull();
  });

  it('names the current batch in the answer heading for multi-batch drafts', async () => {
    await renderPreview();

    expect(
      screen.getByRole('heading', {
        name: 'What you will answer · Batch 1 of 2'
      })
    ).toBeTruthy();
  });

  it('omits the batch label for a single-batch draft', async () => {
    await renderPreview({
      ...FORM_VALUES,
      batches: [
        {
          startDate: FIRST_START,
          endDate: FIRST_END,
          questionnaireIds: ['phq2']
        }
      ]
    });

    expect(
      screen.getByRole('heading', { name: 'What you will answer' })
    ).toBeTruthy();
  });

  it('lists the earliest upcoming batch when no batch is open today', async () => {
    await renderPreview({
      ...FORM_VALUES,
      batches: [
        {
          startDate: dayOffset(20),
          endDate: dayOffset(30),
          questionnaireIds: ['big-five-inventory']
        },
        {
          startDate: dayOffset(40),
          endDate: dayOffset(50),
          questionnaireIds: ['phq2']
        }
      ]
    });

    expect(screen.getByText('About 15 minutes')).toBeTruthy();
    expect(screen.getByText('Big Five Inventory')).toBeTruthy();
    expect(screen.queryByText('PHQ-2')).toBeNull();
  });

  it('falls back to the first batch when every batch has ended', async () => {
    await renderPreview({
      ...FORM_VALUES,
      batches: [
        {
          startDate: dayOffset(-40),
          endDate: dayOffset(-30),
          questionnaireIds: ['big-five-inventory']
        },
        {
          startDate: dayOffset(-20),
          endDate: dayOffset(-10),
          questionnaireIds: ['phq2']
        }
      ]
    });

    expect(screen.getByText('About 15 minutes')).toBeTruthy();
    expect(screen.getByText('Big Five Inventory')).toBeTruthy();
    expect(screen.queryByText('PHQ-2')).toBeNull();
  });

  it('shows the sponsor as group, collaborator names, ethics with reference and the contact email', async () => {
    await renderPreview();

    const runBy = screen.getByRole('heading', { name: 'Who runs this study' });
    const aside = runBy.closest('aside');
    expect(aside).not.toBeNull();
    const facts = within(aside as HTMLElement);

    expect(await facts.findByText('Klinik Sponsor')).toBeTruthy();
    expect(facts.queryByText('Klinik Sehat Jiwa')).toBeNull();
    expect(facts.getByText('Dr. Sari')).toBeTruthy();
    expect(await facts.findByText('Beta Org')).toBeTruthy();
    expect(facts.getByText('Pending Clinic')).toBeTruthy();
    expect(await facts.findByText('Rina Wijaya')).toBeTruthy();
    expect(
      facts.getByText('Approved by an ethics committee · REC-42')
    ).toBeTruthy();
    expect(facts.getByRole('link', { name: 'team@example.org' })).toBeTruthy();
  });

  it('uses the pending sponsor name as group', async () => {
    await renderPreview({
      ...FORM_VALUES,
      sponsorOrganizationId: 'ror:02mhbdp94',
      newOrganizations: [{ key: 'ror:02mhbdp94', name: 'ROR Sponsor Clinic' }],
      collaboratorRoleIds: [],
      collaboratorOrganizationIds: []
    });

    expect(screen.getByText('ROR Sponsor Clinic')).toBeTruthy();
    expect(screen.queryByText('Klinik Sehat Jiwa')).toBeNull();
  });

  it('renders the extra research questions of the draft after the first question', async () => {
    await renderPreview({
      ...FORM_VALUES,
      extraQuestions: [
        { value: 'How long does the effect last?' },
        { value: '   ' },
        { value: 'Do naps help?' }
      ]
    });

    expect(screen.getByText('This study asks')).toBeTruthy();
    const block = screen.getByText('This study asks')
      .parentElement as HTMLElement;
    const items = within(block).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent('How does sleep affect your mood?');
    expect(items[1]).toHaveTextContent('How long does the effect last?');
    expect(items[2]).toHaveTextContent('Do naps help?');
  });

  it('shows the collective goal as zero of the participant target', async () => {
    await renderPreview();

    expect(screen.getByText('0 of 6')).toBeTruthy();
  });

  it('omits the goal when the draft has no participant target', async () => {
    await renderPreview({ ...FORM_VALUES, targetParticipants: undefined });

    expect(screen.queryByText(/of 6/)).toBeNull();
  });
});
