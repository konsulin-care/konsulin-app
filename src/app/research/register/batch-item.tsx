'use client';

import Combobox from '@/components/shared/combobox';
import DatePickerButton from '@/components/shared/date-picker-button';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useTranslations } from '@/i18n';
import { format } from 'date-fns';

import type { FieldErrors, UseFormReturn } from 'react-hook-form';
import type { QuestionnaireOption } from '../shared';
import { renderOptionWithMetadata } from '../shared-components';
import type { FormData } from './research-form';

/**
 * Date field for batch start/end dates.
 */
export function BatchDateField({
  index,
  field,
  errors,
  currentValue,
  setValue,
  isLocked
}: Readonly<{
  index: number;
  field: 'startDate' | 'endDate';
  errors: FieldErrors<FormData>;
  currentValue: string;
  setValue: UseFormReturn<FormData>['setValue'];
  isLocked: boolean;
}>) {
  const t = useTranslations('research');
  const label =
    field === 'startDate' ? t('start_date_label') : t('end_date_label');
  const error = errors.batches?.[index]?.[field]; // skipcq: JS-0075 - safe numeric field-array index

  const dateValue = currentValue ? new Date(currentValue) : undefined;

  /** Persist a date selection into the form field. */
  const handleChange = (date: Date) => {
    const yyyyMMdd = format(date, 'yyyy-MM-dd');
    // skipcq: JS-0098 - fire-and-forget validation
    setValue(`batches.${index}.${field}`, yyyyMMdd, {
      shouldValidate: true
    });
  };

  return (
    <div className='space-y-1'>
      <Label>{label}</Label>
      <DatePickerButton
        value={dateValue}
        onChange={handleChange}
        placeholder={t('select_date_placeholder', {
          label: label.toLowerCase()
        })}
        disabled={isLocked}
      />
      {error && <p className='text-danger text-xs'>{t(error.message ?? '')}</p>}
    </div>
  );
}

/**
 * A single batch card with date fields and questionnaire combobox.
 */
export function BatchItem({
  index,
  errors,
  batchValues,
  setValue,
  onRemoveBatch,
  isLocked,
  availableQuestionnaires = []
}: Readonly<{
  index: number;
  errors: FieldErrors<FormData>;
  batchValues: FormData['batches'][number];
  setValue: UseFormReturn<FormData>['setValue'];
  onRemoveBatch: (index: number) => void;
  isLocked: boolean;
  availableQuestionnaires?: QuestionnaireOption[];
}>) {
  const t = useTranslations('research');
  const hasQuestionnaires = availableQuestionnaires.length > 0;
  const selectedCount = batchValues.questionnaireIds.length;
  const selectedNames = batchValues.questionnaireIds
    .map(id => availableQuestionnaires.find(q => q.code === id)?.name ?? id)
    .join(', ');
  const summary =
    selectedCount > 0
      ? t('batch_selected_count', {
          selected: selectedCount,
          total: availableQuestionnaires.length
        })
      : undefined;

  const handleQuestionnaireSelect = (ids: string[]) => {
    // skipcq: JS-0098 - fire-and-forget validation
    setValue(`batches.${index}.questionnaireIds`, ids, {
      shouldValidate: true
    });
  };

  return (
    <div className='border-border text-foreground space-y-2 rounded-lg border p-4'>
      <div className='flex items-center justify-between'>
        <h3 className='text-sm font-medium'>
          {t('batch_number', { index: index + 1 })}
          {isLocked && (
            <span className='text-muted-foreground ml-2 text-xs'>
              {t('locked')}
            </span>
          )}
        </h3>
        {index > 0 && !isLocked && (
          <Button
            type='button'
            variant='ghost'
            size='sm'
            onClick={() => {
              onRemoveBatch(index);
            }}
          >
            {t('remove')}
          </Button>
        )}
      </div>
      <div className='grid grid-cols-2 gap-2'>
        <BatchDateField
          index={index}
          field='startDate'
          errors={errors}
          currentValue={batchValues.startDate}
          setValue={setValue}
          isLocked={isLocked}
        />
        <BatchDateField
          index={index}
          field='endDate'
          errors={errors}
          currentValue={batchValues.endDate}
          setValue={setValue}
          isLocked={isLocked}
        />
      </div>
      {hasQuestionnaires && (
        <div className='space-y-1'>
          <Label>{t('questionnaires_label')}</Label>
          {isLocked ? (
            <p className='text-charcoal-700 text-sm'>
              {selectedNames || t('none_assigned')}
            </p>
          ) : (
            <div className='space-y-1'>
              <Combobox
                multiple
                options={availableQuestionnaires}
                value={batchValues.questionnaireIds}
                onSelect={handleQuestionnaireSelect}
                summary={summary}
                placeholder={t('add_questionnaire_placeholder')}
                searchPlaceholder={t('combobox_search_placeholder')}
                emptyMessage={t('no_questionnaires')}
                renderOptionLabel={renderOptionWithMetadata}
              />
              {selectedNames && (
                <p className='text-muted-foreground text-sm'>{selectedNames}</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
