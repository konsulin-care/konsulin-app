'use client';

import { AppBar } from '@/components/app-bar';
import { getDisplayName } from '@/components/page-header-utils';
import { useAuth } from '@/context/auth/authContext';
import { useTranslations } from '@/i18n';

/**
 * Renders the hub home app bar with a greeting subtitle and no parents.
 *
 * The page title lives in the body PageHeading, so the bar carries only the
 * greeting of the signed-in display name or the guest label.
 *
 * @returns The app bar element for the home and dashboard routes.
 */
export default function HomeHeader() {
  const { state: authState } = useAuth();
  const t = useTranslations('page-header');
  const name = authState.isAuthenticated
    ? (getDisplayName(authState.userInfo) ?? t('guest'))
    : t('guest');

  return (
    <AppBar subtitle={t('subtitle_greeting', { name })} showBack={false} />
  );
}
