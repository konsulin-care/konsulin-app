'use client';

import AppDrawer from '@/components/ui/app-drawer';
import { useTranslations } from '@/i18n';
import enCommon from '@/messages/en/common.json';
import { formatFee } from '@/utils/fhir/fee';
import type { Money } from 'fhir/r4';

type Props = {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly fee: Money;
};

/**
 * Reads a dotted English common key.
 *
 * @param key - Catalog key to resolve.
 * @returns The English copy, or the key when it is not a string message.
 */
function englishCopy(key: string): string {
  let node: unknown = enCommon;
  for (const part of key.split('.')) {
    if (node === null || typeof node !== 'object') {
      return key;
    }
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === 'string' ? node : key;
}

/**
 * Returns a common-namespace translator, falling back to the English catalog
 * when rendered outside a NextIntlClientProvider (for example isolated unit
 * tests).
 *
 * @returns A translate function for dotted common catalog keys.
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
 * Payment drawer for the "Get Report" assessment flow.
 *
 * Shows the questionnaire fee as the total to pay with a single Pay Now
 * CTA that closes the drawer — the payment backend is not implemented
 * yet, so Pay Now is a placeholder.
 */
export default function ReportPaymentDrawer({
  open,
  onOpenChange,
  fee
}: Props) {
  const t = useCommonCopy();

  /** Closes the payment drawer. */
  const close = () => onOpenChange(false);
  return (
    <AppDrawer
      open={open}
      onClose={close}
      ctaLabel={t('practitioner.pay_now')}
      onCtaClick={close}
    >
      <div className='bg-muted mt-2 flex items-center justify-between rounded-[12px] p-3'>
        <span className='text-charcoal-700 text-[12px]'>{t('total')}</span>
        <span className='text-[16px] font-bold'>{formatFee(fee)}</span>
      </div>
    </AppDrawer>
  );
}
