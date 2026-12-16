'use client';

import { AppBarTrail } from '@/components/app-bar/app-bar-trail';
import { ParentLink } from '@/components/app-bar/parent-link';
import type { Crumb } from '@/components/app-bar/types';
import { PageContextCards } from '@/components/page-context-cards';
import { AuthArea, type GuestAvatar } from '@/components/page-header-sections';
import { getDisplayName } from '@/components/page-header-utils';
import { useAuth } from '@/context/auth/authContext';
import { generateGuestSeed } from '@/utils/guest-seed';
import { generateAvatarPlaceholder } from '@/utils/helper';
import { useEffect, useMemo, useState } from 'react';

interface AppBarProps {
  title: string;
  subtitle?: string;
  parents?: readonly Crumb[];
  contextCards?: boolean;
}

/**
 * Renders the sticky page app bar with an optional breadcrumb parents row,
 * single page title and subtitle, phone auth area, and hub context cards.
 *
 * @param props.title Page title rendered as the only h1.
 * @param props.subtitle Optional one-line subtitle below the title.
 * @param props.parents Ordered ancestor crumbs, root first.
 * @param props.contextCards Whether to render PageContextCards; defaults to
 * true when the page has no parents.
 * @returns The app bar followed by context cards when enabled.
 */
export function AppBar({
  title,
  subtitle,
  parents,
  contextCards
}: Readonly<AppBarProps>) {
  const { state: authState, isLoading: isLoadingAuth } = useAuth();
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 0);
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const guestAvatar: GuestAvatar = useMemo(() => {
    const seed = generateGuestSeed();
    const placeholder = generateAvatarPlaceholder({ id: seed, name: 'Guest' });
    return {
      ...placeholder,
      initials: placeholder.initials ?? '',
      backgroundColor: placeholder.backgroundColor ?? ''
    };
  }, []);

  const displayName = getDisplayName(authState.userInfo);
  const parentCrumbs = parents ?? [];
  const hasParents = parentCrumbs.length > 0;
  const lastParent = parentCrumbs.at(-1);
  const showContextCards = contextCards ?? !parents?.length;

  return (
    <>
      <header
        className={`bg-background sticky top-0 z-20 border-b px-4 ${
          isScrolled ? 'border-border' : 'border-transparent'
        }`}
        data-app-bar-parents={hasParents ? '' : undefined}
      >
        {hasParents && (
          <div className='flex h-6 items-center gap-1'>
            <ParentLink parent={lastParent} />
            <AppBarTrail parents={parentCrumbs} />
          </div>
        )}
        <div className='flex h-14 items-center gap-3'>
          <div className='min-w-0 flex-1'>
            <h1 className='text-foreground truncate text-lg font-bold'>
              {title}
            </h1>
            {subtitle ? (
              <p className='text-muted-foreground truncate text-xs'>
                {subtitle}
              </p>
            ) : null}
          </div>
          <div className='md:hidden'>
            <AuthArea
              isLoading={isLoadingAuth}
              isAuthenticated={authState.isAuthenticated}
              indicator=''
              displayName={displayName}
              guestAvatar={guestAvatar}
            />
          </div>
        </div>
      </header>
      {showContextCards ? <PageContextCards /> : null}
    </>
  );
}
