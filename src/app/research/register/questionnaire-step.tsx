'use client';

import Combobox from '@/components/shared/combobox';
import QuestionnaireChip from '@/components/shared/questionnaire-chip';
import { Button } from '@/components/ui/button';
import { useTranslations } from '@/i18n';

import { FormSection } from '../form-section';
import type { QuestionnaireOption } from '../shared';
import { renderOptionWithMetadata } from '../shared-components';

/**
 * Sums the known durations of the selected questionnaires.
 *
 * @param options - Library options carrying the duration metadata.
 * @param selectedIds - Codes of the currently selected questionnaires.
 * @returns Total duration in minutes, ignoring unknown durations.
 */
function totalMinutes(
  options: QuestionnaireOption[],
  selectedIds: string[]
): number {
  let sum = 0;
  for (const id of selectedIds) {
    const duration = options.find(option => option.code === id)?.duration;
    sum += duration ?? 0;
  }
  return sum;
}

/**
 * Step 2: Questionnaire Selection
 *
 * Combobox at top, upload button below, selected chips at bottom.
 *
 * @param props - library options, selected ids, selection and upload callbacks
 * @returns the questionnaire selection form section
 */
export function Step2({
  libraryOptions,
  selectedIds,
  onSelect,
  onOpenUploadDrawer
}: Readonly<{
  libraryOptions: QuestionnaireOption[];
  selectedIds: string[];
  onSelect: (ids: string[]) => void;
  onOpenUploadDrawer: () => void;
}>) {
  const t = useTranslations('research');
  const minutes = totalMinutes(libraryOptions, selectedIds);

  /** Deselect a questionnaire by its code. */
  const handleRemove = (code: string) => {
    onSelect(selectedIds.filter(id => id !== code));
  };

  return (
    <FormSection
      title={t('questionnaire_selection')}
      hint={t('sections.questionnaires_hint')}
    >
      <Combobox
        multiple
        options={libraryOptions}
        value={selectedIds}
        onSelect={onSelect}
        placeholder={t('questionnaire_search_placeholder')}
        searchPlaceholder={t('combobox_search_placeholder')}
        emptyMessage={t('no_questionnaires')}
        renderOptionLabel={renderOptionWithMetadata}
      />
      <Button type='button' variant='outline' onClick={onOpenUploadDrawer}>
        {t('upload_custom')}
      </Button>
      {selectedIds.length > 0 && (
        <div className='space-y-2'>
          <div className='flex items-baseline gap-2'>
            <p className='text-sm font-medium'>
              {t('selected_count', { count: selectedIds.length })}
            </p>
            {minutes > 0 && (
              <span className='text-muted-foreground text-xs'>
                {t('selected_minutes', { minutes })}
              </span>
            )}
          </div>
          <div className='space-y-2'>
            {selectedIds.map(id => {
              const option = libraryOptions.find(q => q.code === id);
              return (
                <QuestionnaireChip
                  key={id}
                  name={option?.name ?? id}
                  duration={option?.duration}
                  category={option?.category}
                  onRemove={() => {
                    handleRemove(id);
                  }}
                />
              );
            })}
          </div>
        </div>
      )}
    </FormSection>
  );
}
