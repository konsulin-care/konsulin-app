import { CollectiveGoal } from '@/app/research/collective-goal';
import { useTranslations } from '@/i18n';
import { useStudyCollaboratorNames } from '@/services/api/study-parties';
import type { StudyCollaboratorName } from '@/utils/fhir/study-party-names';
import type { ResearchStudy } from 'fhir/r4';

export type EthicsCode = 'applying' | 'approved' | 'exempt';

const NO_COLLABORATORS: StudyCollaboratorName[] = [];

export interface StudySideFactsProps {
  study: ResearchStudy;
  isPatient: boolean;
  isGuest?: boolean;
  isConsented?: boolean;
  group?: string;
  lead?: string;
  ethics?: EthicsCode;
}

/**
 * Renders one label and value row.
 * @param props - label and value
 * @returns the row
 */
function Fact({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <div className='border-border border-b py-2'>
      <dt className='text-muted-foreground text-sm'>{label}</dt>
      <dd className='text-sm font-medium'>{value}</dd>
    </div>
  );
}

/** Props for the collaborators fact. */
interface CollaboratorsFactProps {
  label: string;
  unknown: string;
  names: StudyCollaboratorName[];
}

/**
 * Renders the collaborator names, one per line.
 * @param props - labels and resolved collaborator names
 * @returns the collaborator fact
 */
function CollaboratorsFact({
  label,
  unknown,
  names
}: Readonly<CollaboratorsFactProps>) {
  return (
    <div className='border-border border-b py-2'>
      <dt className='text-muted-foreground text-sm'>{label}</dt>
      <dd className='text-sm font-medium'>
        {names.map(collaborator => (
          <span key={collaborator.reference} className='block'>
            {collaborator.name ?? unknown}
          </span>
        ))}
      </dd>
    </div>
  );
}

/**
 * Side facts of a study: collective count (patients and guests), run by, lead
 * researcher, ethics status and the platform line.
 * @param props - study, role flags and metadata
 * @returns the side facts block
 */
export function StudySideFacts({
  study,
  isPatient,
  isGuest = false,
  isConsented = false,
  group,
  lead,
  ethics
}: Readonly<StudySideFactsProps>) {
  const t = useTranslations('research');
  const { data: collaborators = NO_COLLABORATORS } =
    useStudyCollaboratorNames(study);
  const ethicsText = ethics
    ? t(`side_facts.ethics_${ethics}`)
    : t('side_facts.ethics_not_stated');
  return (
    <aside className='flex flex-col gap-2'>
      {isPatient || isGuest ? (
        <CollectiveGoal study={study} isConsented={isConsented} />
      ) : null}
      <dl>
        <Fact
          label={t('side_facts.run_by')}
          value={group || t('side_facts.run_by_fallback')}
        />
        {lead ? <Fact label={t('side_facts.lead')} value={lead} /> : null}
        {collaborators.length > 0 ? (
          <CollaboratorsFact
            label={t('study.collaborators')}
            unknown={t('study.unknown_party')}
            names={collaborators}
          />
        ) : null}
        <Fact label={t('side_facts.ethics')} value={ethicsText} />
      </dl>
      <p className='text-muted-foreground text-sm'>
        {t('side_facts.platform')}
      </p>
    </aside>
  );
}
