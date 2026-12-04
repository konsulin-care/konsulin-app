'use client';

import { useTranslations } from '@/i18n';
import enCommon from '@/messages/en/common.json';
import type { EmergencyResource } from '@/types/recommendation-interview';
import { Phone } from 'lucide-react';
import { NextIntlClientProvider } from 'next-intl';
import { Component, Fragment, createElement, type ReactNode } from 'react';

interface TranslationFallbackProps {
  /** Subtree that may require a missing intl provider. */
  readonly children: ReactNode;
}

interface TranslationFallbackState {
  /** Whether the subtree failed because no intl provider was available. */
  readonly failed: boolean;
}

/**
 * Renders children with the app intl provider and falls back to the English
 * catalog only when an isolated render has no provider (tests, stories).
 */
class TranslationFallback extends Component<
  TranslationFallbackProps,
  TranslationFallbackState
> {
  state: TranslationFallbackState = { failed: false };

  /** Switches the subtree to the English fallback provider after a failure. */
  static getDerivedStateFromError(): TranslationFallbackState {
    return { failed: true };
  }

  render(): ReactNode {
    if (this.state.failed) {
      return (
        <NextIntlClientProvider locale='en' messages={{ common: enCommon }}>
          {this.props.children}
        </NextIntlClientProvider>
      );
    }
    return createElement(Fragment, null, this.props.children);
  }
}

interface EmergencyBannerProps {
  /** Emergency helplines to render as tap-to-call links. */
  resources: EmergencyResource[];
}

/** Builds a `tel:` URI, appending the extension after a comma pause. */
function buildTelHref(resource: EmergencyResource): string {
  return resource.extension
    ? `tel:${resource.phone},${resource.extension}`
    : `tel:${resource.phone}`;
}

/**
 * Hotline hint paragraph translated through the common namespace.
 *
 * @returns Translated paragraph node
 */
function HotlineHint() {
  const t = useTranslations('common');
  return (
    <p className='text-warning-deep text-[12px] font-semibold'>
      {t('emergency.hotline_hint')}
    </p>
  );
}

/**
 * Non-blocking emergency nudge banner.
 *
 * Shows Indonesia crisis hotlines as single-tap deep links. It never blocks
 * the booking flow — it only nudges the user that immediate help exists.
 *
 * @param props.resources - Hotlines to surface
 */
export function EmergencyBanner({ resources }: Readonly<EmergencyBannerProps>) {
  if (resources.length === 0) return null;
  return (
    <output
      data-testid='emergency-banner'
      className='border-warning-deep bg-warning-tint mt-4 rounded-lg border p-3'
    >
      <TranslationFallback>
        <HotlineHint />
      </TranslationFallback>
      <ul className='mt-2 flex flex-col gap-2'>
        {resources.map(resource => (
          <li key={`${resource.name}-${resource.phone}`}>
            <a
              href={buildTelHref(resource)}
              className='text-warning-deep flex items-center gap-2 text-[13px] font-medium underline'
            >
              <Phone className='h-3.5 w-3.5' aria-hidden='true' />
              <span>{resource.name}</span>
              <span className='text-warning-deep no-underline'>
                {resource.phone}
                {resource.extension ? ` ext. ${resource.extension}` : ''}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </output>
  );
}

export default EmergencyBanner;
