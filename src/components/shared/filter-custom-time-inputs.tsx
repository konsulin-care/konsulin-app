'use client';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useTranslations } from '@/i18n';

type Props = {
  readonly startTime: string;
  readonly endTime: string;
  readonly onStartTimeChange: (value: string) => void;
  readonly onEndTimeChange: (value: string) => void;
};

/**
 * Start and end time inputs for the custom time filter.
 *
 * @param props - Controlled time values and their change handlers.
 * @returns The custom start/end time input group.
 */
export default function FilterCustomTimeInputs({
  startTime,
  endTime,
  onStartTimeChange,
  onEndTimeChange
}: Props) {
  const t = useTranslations('common');
  return (
    <div className='mt-8 flex gap-4'>
      <div className='grid w-full max-w-sm items-center gap-1.5'>
        <Label htmlFor='start_time'>{t('location.start_time')}</Label>
        <Input
          onChange={e => onStartTimeChange(e.target.value)}
          value={startTime}
          id='start_time'
          className='block p-4'
          type='time'
        />
      </div>
      <div className='grid w-full max-w-sm items-center gap-1.5'>
        <Label htmlFor='end_time'>{t('location.end_time')}</Label>
        <Input
          min={startTime}
          onChange={e => onEndTimeChange(e.target.value)}
          value={endTime}
          id='end_time'
          className='block p-4'
          type='time'
        />
      </div>
    </div>
  );
}
