'use client';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { useTranslations } from '@/i18n';
import { Plus, Trash2 } from 'lucide-react';
import type { Control, FieldErrors, UseFormReturn } from 'react-hook-form';
import { useController, useFieldArray } from 'react-hook-form';
import {
  ETHICS_STATUSES,
  type StudyMetadataFormValues
} from './study-metadata-schema';

/** Message keys for the ethics radio options. */
const ETHICS_LABEL_KEYS = {
  applying: 'side_facts.ethics_applying',
  approved: 'side_facts.ethics_approved',
  exempt: 'side_facts.ethics_exempt'
} as const;

interface ResearchQuestionFieldProps {
  register: UseFormReturn<StudyMetadataFormValues>['register'];
  control?: Control<StudyMetadataFormValues>;
  errors: FieldErrors<StudyMetadataFormValues>;
}

/** Extra questions allowed on top of the required first question. */
const MAX_EXTRA_QUESTIONS = 4;

/** Number of the first extra question, since the main one is question 1. */
const FIRST_EXTRA_QUESTION_NUMBER = 2;

interface ExtraQuestionsFieldProps {
  register: UseFormReturn<StudyMetadataFormValues>['register'];
  control: Control<StudyMetadataFormValues>;
}

/**
 * Optional research question rows with their add and remove controls.
 * @param props - react-hook-form register and control for the metadata step
 * @returns the extra question field array block
 */
function ExtraQuestionsField({
  register,
  control
}: Readonly<ExtraQuestionsFieldProps>) {
  const t = useTranslations('research');
  const { fields, append, remove } = useFieldArray({
    control,
    name: 'extraQuestions'
  });
  const canAddMore = fields.length < MAX_EXTRA_QUESTIONS;

  return (
    <>
      {fields.map((field, index) => {
        const questionNumber = index + FIRST_EXTRA_QUESTION_NUMBER;
        const inputId = `metadata-question-${questionNumber}`;
        return (
          <div
            key={field.id}
            className='animate-in fade-in space-y-2 duration-200 motion-reduce:animate-none'
          >
            <div className='flex items-center justify-between gap-2'>
              <Label htmlFor={inputId}>
                {t('metadata.extra_question_label', {
                  index: questionNumber
                })}
              </Label>
              <Button
                type='button'
                variant='ghost'
                size='icon'
                aria-label={t('metadata.remove_question', {
                  index: questionNumber
                })}
                onClick={() => remove(index)}
              >
                <Trash2 aria-hidden='true' className='h-4 w-4' />
              </Button>
            </div>
            <Input
              id={inputId}
              {...register(`extraQuestions.${index}.value`)}
            />
          </div>
        );
      })}
      {canAddMore && (
        <Button
          type='button'
          variant='ghost'
          size='sm'
          onClick={() => append({ value: '' })}
        >
          <Plus aria-hidden='true' className='h-4 w-4' />
          {t('metadata.add_question')}
        </Button>
      )}
    </>
  );
}

/**
 * Research question input with its hint in a separate described-by element,
 * followed by the optional extra questions field array.
 * @param props - react-hook-form register, optional control and errors
 * @returns the research question field block
 */
export function ResearchQuestionField({
  register,
  control,
  errors
}: Readonly<ResearchQuestionFieldProps>) {
  const t = useTranslations('research');

  return (
    <div className='space-y-2'>
      <Label htmlFor='metadata-question'>{t('metadata.question')}</Label>
      <Textarea
        id='metadata-question'
        rows={3}
        aria-describedby='metadata-question-hint'
        {...register('researchQuestion')}
      />
      <p id='metadata-question-hint' className='text-muted-foreground text-xs'>
        {t('metadata.question_hint')}
      </p>
      {errors.researchQuestion && (
        <p className='text-danger text-sm'>
          {t(errors.researchQuestion.message ?? '')}
        </p>
      )}
      {control && <ExtraQuestionsField register={register} control={control} />}
    </div>
  );
}

interface WhoCanJoinFieldProps {
  register: UseFormReturn<StudyMetadataFormValues>['register'];
}

/**
 * Who-can-join input labelled optional, with its example in a hint element.
 * @param props - react-hook-form register for the metadata step
 * @returns the who-can-join field block
 */
export function WhoCanJoinField({ register }: Readonly<WhoCanJoinFieldProps>) {
  const t = useTranslations('research');

  return (
    <div className='space-y-2'>
      <div className='flex items-center gap-2'>
        <Label htmlFor='metadata-who'>{t('metadata.who')}</Label>
        <span className='bg-muted text-muted-foreground rounded px-1.5 py-0.5 text-xs'>
          {t('metadata.optional')}
        </span>
      </div>
      <Input
        id='metadata-who'
        aria-describedby='metadata-who-hint'
        {...register('whoCanJoin')}
      />
      <p id='metadata-who-hint' className='text-muted-foreground text-xs'>
        {t('metadata.who_hint')}
      </p>
    </div>
  );
}

interface EthicsFieldsProps {
  register: UseFormReturn<StudyMetadataFormValues>['register'];
  control: Control<StudyMetadataFormValues>;
}

/**
 * Ethics status option cards plus the conditional approval reference and the
 * findings checkbox.
 * @param props - react-hook-form register and control for the metadata step
 * @returns the ethics block
 */
export function EthicsFields({
  register,
  control
}: Readonly<EthicsFieldsProps>) {
  const t = useTranslations('research');
  const ethicsStatus = useController({ control, name: 'ethicsStatus' });
  const sharesFindings = useController({ control, name: 'sharesFindings' });
  const isApproved = ethicsStatus.field.value === 'approved';

  return (
    <div className='space-y-4'>
      <fieldset className='space-y-2'>
        <legend className='text-sm font-medium'>{t('metadata.ethics')}</legend>
        <RadioGroup
          value={ethicsStatus.field.value}
          onValueChange={ethicsStatus.field.onChange}
          aria-label={t('metadata.ethics')}
          className='grid gap-2'
        >
          {ETHICS_STATUSES.map(status => (
            <label
              key={status}
              className='border-input bg-card hover:bg-accent/40 has-[[data-state=checked]]:border-turquoise-deep flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm'
            >
              <RadioGroupItem value={status} />
              <span>{t(ETHICS_LABEL_KEYS[status])}</span>
            </label>
          ))}
        </RadioGroup>
      </fieldset>
      {isApproved && (
        <div className='space-y-2'>
          <Label htmlFor='metadata-ethics-reference'>
            {t('metadata.ethics_reference')}
          </Label>
          <Input
            id='metadata-ethics-reference'
            {...register('ethicsReference')}
          />
        </div>
      )}
      <div className='flex min-h-11 items-center gap-2'>
        <Checkbox
          id='metadata-findings'
          checked={sharesFindings.field.value}
          onCheckedChange={value =>
            sharesFindings.field.onChange(value === true)
          }
        />
        <Label htmlFor='metadata-findings' className='text-sm font-normal'>
          {t('metadata.findings')}
        </Label>
      </div>
    </div>
  );
}

interface TitleStepMetadataFieldsProps {
  groupName: string;
  register: UseFormReturn<StudyMetadataFormValues>['register'];
  control: Control<StudyMetadataFormValues>;
  errors: FieldErrors<StudyMetadataFormValues>;
}

/**
 * Study metadata fields shown on the title step of the researcher form.
 * The group name is rendered as static text because it comes from the
 * organization and cannot be edited here.
 * @param props - group name, react-hook-form register, control and errors
 * @returns the metadata field block
 */
export function TitleStepMetadataFields({
  groupName,
  register,
  control,
  errors
}: Readonly<TitleStepMetadataFieldsProps>) {
  const t = useTranslations('research');

  return (
    <div className='space-y-4'>
      <div className='space-y-1'>
        <p className='text-sm font-medium'>{t('metadata.group')}</p>
        <p className='text-foreground text-sm'>{groupName}</p>
      </div>
      <ResearchQuestionField
        register={register}
        control={control}
        errors={errors}
      />
      <WhoCanJoinField register={register} />
      <EthicsFields register={register} control={control} />
    </div>
  );
}
