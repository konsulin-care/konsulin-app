import { PractitionerInfo } from '@/components/practitioner/practitioner-info';
import { useTranslations } from '@/i18n';
import enCommon from '@/messages/en/common.json';
import { formatCurrencyValue } from '@/utils/fhir/fee';
import type { Invoice } from 'fhir/r4';
import { Calendar, Clock, MapPin } from 'lucide-react';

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

type AppointmentSummaryProps = {
  practitionerAvatar?: {
    photoUrl?: string;
    initials?: string;
    backgroundColor?: string;
    seed?: string;
  };
  practitionerOrganizationName?: string;
  practitionerName?: string;
  /** Name of the healthcare service being booked. */
  healthcareServiceName?: string;
  dateFormatted: string;
  timeFormatted: string;
  /** Invoice — when totalNet exists, a Total row is rendered. */
  invoice?: Invoice;
};

type ServiceDetailsProps = {
  dateFormatted: string;
  timeFormatted: string;
  locationName?: string;
};

/** Date, time, and optional location rows for the appointment summary card. */
function ServiceDetails({
  dateFormatted,
  timeFormatted,
  locationName
}: Readonly<ServiceDetailsProps>) {
  return (
    <div className='border-border flex flex-col gap-2 rounded-[14px] border p-3'>
      <div className='flex items-center gap-2'>
        <Calendar size={14} className='text-muted-foreground' />
        <span className='text-foreground text-[12px]'>{dateFormatted}</span>
      </div>
      <div className='flex items-center gap-2'>
        <Clock size={14} className='text-muted-foreground' />
        <span className='text-foreground text-[12px]'>{timeFormatted}</span>
      </div>
      {locationName && (
        <div className='flex items-center gap-2'>
          <MapPin size={14} className='text-muted-foreground' />
          <span className='text-foreground text-[12px]'>{locationName}</span>
        </div>
      )}
    </div>
  );
}

/**
 * Shared appointment summary block used by the payment and payment-pending
 * drawers: practitioner identity, service name, date/time/location rows,
 * and the invoice Total row when available.
 */
export default function AppointmentSummary({
  practitionerAvatar,
  practitionerOrganizationName,
  practitionerName,
  healthcareServiceName,
  dateFormatted,
  timeFormatted,
  invoice
}: Readonly<AppointmentSummaryProps>) {
  const t = useCommonCopy();
  const serviceNames = healthcareServiceName ?? t('consultation');
  const formattedPrice = invoice?.totalNet
    ? formatCurrencyValue(invoice.totalNet.value, invoice.totalNet.currency)
    : '-';

  return (
    <div className='flex flex-col gap-4'>
      <PractitionerInfo
        practitionerAvatar={practitionerAvatar}
        practitionerOrganizationName={practitionerOrganizationName}
        practitionerName={practitionerName}
      />

      <div className='text-foreground text-center text-[14px] font-medium'>
        {serviceNames}
      </div>

      <ServiceDetails
        dateFormatted={dateFormatted}
        timeFormatted={timeFormatted}
        locationName={practitionerOrganizationName}
      />

      {invoice?.totalNet && (
        <div className='bg-muted mt-2 flex items-center justify-between rounded-[12px] p-3'>
          <span className='text-charcoal-700 text-[12px]'>{t('total')}</span>
          <span className='text-[16px] font-bold'>{formattedPrice}</span>
        </div>
      )}
    </div>
  );
}
