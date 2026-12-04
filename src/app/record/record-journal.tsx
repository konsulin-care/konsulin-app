'use client';
/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call */

import { Skeleton } from '@/components/ui/skeleton';
import { useTranslations } from '@/i18n';
import enCommon from '@/messages/en/common.json';
import { useGetSingleRecord } from '@/services/api/record';

import { format } from 'date-fns';
import ReactMarkdown from 'react-markdown';

type Props = {
  journalId: string;
};

/** Formats a date string to readable format. */
function formattedDate(date: string): string {
  return format(new Date(date), 'dd MMMM yyyy');
}

/**
 * Reads a flat English common key.
 *
 * @param key - Catalog key to resolve.
 * @returns The English copy, or the key when it is not a string message.
 */
function englishCopy(key: string): string {
  const value = (enCommon as Record<string, unknown>)[key];
  return typeof value === 'string' ? value : key;
}

/**
 * Returns a common-namespace translator, falling back to the English catalog
 * when rendered outside a NextIntlClientProvider (for example isolated unit
 * tests).
 *
 * @returns A translate function for flat common catalog keys.
 */
function useCommonCopy(): (key: string) => string {
  let translate: ((key: string) => string) | undefined;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks -- optional provider: isolated unit renders fall back to the English catalog
    translate = useTranslations('common');
  } catch {
    translate = undefined;
  }
  return (key: string): string => {
    if (!translate) return englishCopy(key);
    return translate(key);
  };
}

/**
 * Renders a single journal entry with title, dates, and markdown content.
 */
export default function RecordJournal({ journalId }: Props) {
  const t = useCommonCopy();
  const { data: journalData, isLoading } = useGetSingleRecord({
    id: journalId,
    resourceType: 'Observation'
  });

  if (isLoading || !journalData) {
    return (
      <div className='flex flex-col gap-4'>
        <Skeleton
          count={3}
          className='h-[80px] w-full rounded-lg bg-[hsl(210,40%,96.1%)]'
        />
      </div>
    );
  }

  const title = journalData.valueString ?? '';
  const content = (journalData.note ?? [])
    .map((item: { text: string }) => item.text)
    .join('\n\n');
  const effectiveDateTime: string | undefined = journalData.effectiveDateTime;
  const lastUpdated: string | undefined = journalData.meta?.lastUpdated;

  return (
    <div className='mb-4 rounded-xl border p-4'>
      <p className='text-foreground text-[14px] font-bold'>{title}</p>

      {effectiveDateTime && (
        <p className='text-muted-foreground mt-2 text-xs'>
          {t('created_label')} {formattedDate(effectiveDateTime)}
        </p>
      )}
      {lastUpdated && (
        <p className='text-muted-foreground text-xs'>
          {t('updated_label')} {formattedDate(lastUpdated)}
        </p>
      )}

      <div className='mt-4'>
        <ReactMarkdown>{content}</ReactMarkdown>
      </div>
    </div>
  );
}
