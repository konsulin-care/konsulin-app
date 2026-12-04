'use client';

import { useTranslations } from '@/i18n';
import { cn } from '@/lib/utils';
import enCommon from '@/messages/en/common.json';
import {
  AVATAR_FALLBACK_COLOR,
  generateAvatarSvgDataUrl
} from '@/utils/gradientAvatar';
import Image from 'next/image';
import { useMemo, useState } from 'react';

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

type Props = {
  photoUrl?: string;
  height?: number;
  width?: number;
  initials: string;
  backgroundColor?: string; // NOSONAR: kept for API compat; fallback uses brand color (post-RC follow-up to wire prop)
  className?: string;
  imageClassName?: string;
  isRadiusIcon?: boolean;
  seed?: string;
};

/**
 *
 */
export default function Avatar({
  photoUrl,
  initials,
  height = 100,
  width = 100,
  className = '',
  imageClassName = '',
  isRadiusIcon = true,
  seed
}: Props) {
  const t = useCommonCopy();
  const [fallback, setFallback] = useState(false);

  const generatedUrl = useMemo(() => {
    if (photoUrl || !seed) return null;
    return generateAvatarSvgDataUrl(seed, initials);
  }, [photoUrl, seed, initials]);

  const displayUrl = photoUrl || generatedUrl;

  return displayUrl && !fallback ? (
    <Image
      className={cn(
        isRadiusIcon ? 'rounded-full object-cover' : '',
        imageClassName
      )}
      src={displayUrl}
      alt={t('avatar.alt')}
      width={width}
      height={height}
      style={{ height, width }}
      unoptimized
      onError={() => setFallback(true)}
    />
  ) : (
    <div
      className={cn(
        'flex items-center justify-center rounded-full font-bold text-white',
        className
      )}
      style={{ backgroundColor: AVATAR_FALLBACK_COLOR, height, width }}
    >
      {initials}
    </div>
  );
}
