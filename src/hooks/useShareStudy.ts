'use client';

import { useTranslations } from '@/i18n';
import { buildShareUrl } from '@/utils/referral';
import { useCallback, useEffect, useState } from 'react';

export interface UseShareStudyParams {
  studyId: string;
  isPatient: boolean;
  fhirId?: string;
  /** Recruitment organization id appended as `org=<id>` to the share URL. */
  organizationId?: string;
  /** Research study title interpolated into the shared text. */
  title?: string;
  /**
   * Whether the native Web Share API may be used. Defaults to `true`.
   * When `false`, the payload is always copied to the clipboard instead.
   */
  nativeShare?: boolean;
  /** Called after the clipboard fallback successfully copies the message. */
  onCopied?: () => void;
}

/**
 * Study-scoped share handler for the research carousel and completion drawer.
 *
 * Builds `/study?id={studyId}` (plus `ref=p_{fhirId}` for patients and
 * `org={organizationId}` when a recruitment organization is given) and, when a
 * title is given, the translated `research.share_message` invite
 * followed by a newline and the URL. Shares via the native Web Share API when
 * it accepts the payload, with a clipboard fallback that copies the full
 * message and flips a "Copied!" state.
 *
 * @param params - Study to deep-link, attribution, the recruitment
 *   organization, the study title, native share preference, and the
 *   clipboard-copied callback.
 * @returns The share URL, the copied flag, and the share handler.
 */
export function useShareStudy({
  studyId,
  isPatient,
  fhirId,
  organizationId,
  title,
  nativeShare = true,
  onCopied
}: UseShareStudyParams): {
  shareUrl: string;
  copied: boolean;
  handleShare: () => Promise<void>;
} {
  const t = useTranslations('research');
  const [origin, setOrigin] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const shareUrl = buildShareUrl({
    origin,
    isPatient,
    fhirId,
    studyId,
    organizationId
  });
  const message = title
    ? `${t('share_message', { title })}\n${shareUrl}`
    : shareUrl;

  const handleShare = useCallback(async () => {
    try {
      const payload = { title, text: message, url: shareUrl };
      // Feature-detect via typeof: lib.dom types navigator.share/canShare as
      // non-optional, but older browsers lack them at runtime.
      if (
        nativeShare &&
        typeof navigator.share === 'function' &&
        (typeof navigator.canShare !== 'function' ||
          navigator.canShare(payload))
      ) {
        await navigator.share(payload);
      } else {
        await navigator.clipboard.writeText(message);
        setCopied(true);
        onCopied?.();
      }
    } catch {
      // Share sheet dismissed or clipboard unavailable.
    }
  }, [message, nativeShare, onCopied, shareUrl, title]);

  return { shareUrl, copied, handleShare };
}
