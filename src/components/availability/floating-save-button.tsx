'use client';

import { LoadingSpinnerIcon } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { useTranslations } from '@/i18n';
import { FloatingSaveButtonProps } from '@/types/availability';

/**
 *
 */
export default function FloatingSaveButton({
  isSaving,
  hasChanges,
  onSave,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  onCancel
}: FloatingSaveButtonProps) {
  const t = useTranslations('common');
  return (
    <div className='fixed right-6 bottom-6 z-50 flex gap-2 md:right-[max(1.5rem,calc((100vw-var(--shell-offset,0px)-40rem)/2+1.5rem))]'>
      <Button
        onClick={onSave}
        disabled={!hasChanges || isSaving}
        className='bg-primary hover:bg-primary/90 text-primary-foreground h-12 rounded-full px-6 shadow-lg'
        size='lg'
      >
        {isSaving ? (
          <>
            <LoadingSpinnerIcon
              stroke='white'
              width={20}
              height={20}
              className='mr-2 animate-spin'
            />
            {t('saving')}
          </>
        ) : (
          t('practitioner.save_changes')
        )}
      </Button>
    </div>
  );
}
