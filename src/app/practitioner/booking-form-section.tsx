import { LoadingSpinnerIcon } from '@/components/icons';
import { Button, buttonVariants } from '@/components/ui/button';

import { Textarea } from '@/components/ui/textarea';
import type { IStateBooking } from '@/context/booking/bookingTypes';
import { useTranslations } from '@/i18n';
import { cn, conjunction } from '@/lib/utils';
import type { PractitionerRole, Schedule } from 'fhir/r4';
import type { AppRouterInstance } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import type { TransitionStartFunction } from 'react';
import { getSlotMinutesText } from './utils';

type Props = {
  bookingForm: { session_type: string; problem_brief: string };
  bookingState: IStateBooking;
  errorForm: string[] | null;
  handleBookingInformationChange: (key: string, value: string) => void;
  handleSubmitForm: () => void;
  scheduleId: string;
  hideCta?: boolean;
  isCreateAppointmentLoading: boolean;
  isPaying: boolean;
  isAuthenticated: boolean;
  isPending: boolean;
  practitionerRole: PractitionerRole;
  selectedSlotId: string | null;
  scheduleById: Schedule | undefined;
  router: AppRouterInstance;
  saveIntent: (kind: string, payload: Record<string, unknown>) => void;
  startTransition: TransitionStartFunction;
  setIsOpen: (open: boolean) => void;
  /** First given name of the practitioner for personalized label. */
  practitionerGivenName?: string;
};

/** Booking form with problem brief and submit handler. */
export default function BookingFormSection({
  bookingForm,
  bookingState,
  errorForm,
  handleBookingInformationChange,
  handleSubmitForm,
  scheduleId,
  isCreateAppointmentLoading,
  isPaying,
  isAuthenticated,
  isPending,
  practitionerRole,
  selectedSlotId,
  scheduleById,
  router,
  saveIntent,
  startTransition,
  setIsOpen,
  hideCta = false,
  practitionerGivenName
}: Readonly<Props>) {
  const t = useTranslations('common');
  const label = t('practitioner.problem_brief_label', {
    name: practitionerGivenName ?? t('practitioner.default_doctor')
  });
  return (
    <>
      <div className='mt-4 text-[12px] font-bold'>
        {label}
        <span className='text-destructive ml-0.5'>*</span>
      </div>
      <div className='mt-2 mb-4'>
        <Textarea
          value={bookingForm.problem_brief}
          onChange={e => {
            handleBookingInformationChange('problem_brief', e.target.value);
          }}
          placeholder={t('practitioner.booking_placeholder')}
          className='bg-card text-foreground w-full resize-none text-[12px]'
        />
      </div>

      {errorForm && (
        <div className='text-destructive mb-4 text-sm'>
          {t('validation.complete_fields', {
            fields: conjunction(errorForm)
          })}
        </div>
      )}

      {!hideCta && (
        <>
          {isAuthenticated ? (
            <Button
              className='bg-primary text-primary-foreground mt-auto rounded-xl disabled:opacity-50'
              onClick={handleSubmitForm}
              disabled={
                isCreateAppointmentLoading ||
                isPaying ||
                !scheduleId ||
                !bookingState.startTime ||
                !bookingForm.problem_brief.trim()
              }
            >
              {isCreateAppointmentLoading || isPaying ? (
                <LoadingSpinnerIcon
                  stroke='white'
                  width={20}
                  height={20}
                  className='animate-spin'
                />
              ) : (
                `${t('practitioner.book_now')}${getSlotMinutesText(scheduleById)}`
              )}
            </Button>
          ) : (
            <Button
              className='bg-primary text-primary-foreground mt-auto w-full rounded-[32px] py-2 text-[14px] font-bold'
              disabled={isPending}
              onClick={() => {
                saveIntent('appointment', {
                  path: `/practitioner?id=${practitionerRole.id}`,
                  slot: {
                    date: bookingState.date,
                    startTime: bookingState.startTime,
                    slotId: selectedSlotId
                  },
                  formData: bookingForm
                });

                startTransition(() => {
                  router.push('/auth');
                });
              }}
            >
              {isPending ? (
                <LoadingSpinnerIcon
                  stroke='white'
                  width={20}
                  height={20}
                  className='animate-spin'
                />
              ) : (
                t('practitioner.login_to_book')
              )}
            </Button>
          )}
          <Button
            onClick={() => {
              setIsOpen(false);
            }}
            variant='outline'
            className={cn(
              buttonVariants({ variant: 'outline' }),
              'mt-2 w-full rounded-xl border-0'
            )}
          >
            {t('cancel')}
          </Button>
        </>
      )}
    </>
  );
}
