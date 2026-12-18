'use client';

import { AppBarTrail } from '@/components/app-bar/app-bar-trail';
import { usePageHeading } from '@/components/app-bar/page-heading';
import {
  BackControl,
  type BackBehavior
} from '@/components/app-bar/parent-link';
import type { Crumb } from '@/components/app-bar/types';
import { PageContextCards } from '@/components/page-context-cards';
import { AuthArea, type GuestAvatar } from '@/components/page-header-sections';
import { getDisplayName } from '@/components/page-header-utils';
import { useAuth } from '@/context/auth/authContext';
import { generateGuestSeed } from '@/utils/guest-seed';
import { generateAvatarPlaceholder } from '@/utils/helper';
import { useEffect, useMemo, useState } from 'react';

interface AppBarProps {
  /**
   * @deprecated Ignored; the title now mirrors the body PageHeading. Kept
   * temporarily so unmigrated pages still typecheck.
   */
  title?: string;
  subtitle?: string;
  parents?: readonly Crumb[];
  contextCards?: boolean;
  showBack?: boolean;
  backBehavior?: BackBehavior;
}

const COLLAPSE_DISTANCE = 64;
const SUBTITLE_SHIFT_PX = 14;

/**
 * Tracks how far the page has scrolled toward the collapsed app-bar state.
 *
 * @returns Progress from 0 at the top of the page to 1 once fully collapsed.
 */
function useCollapseProgress(): number {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const handleScroll = () => {
      const next = Math.min(1, Math.max(0, window.scrollY / COLLAPSE_DISTANCE));
      setProgress(next);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return progress;
}

interface TitleBlockProps {
  heading: string;
  subtitle?: string;
  progress: number;
}

/**
 * Renders the centered title and subtitle block with crossfading layers.
 *
 * @param props.heading Heading mirror published by the body PageHeading.
 * @param props.subtitle Optional compact page subtitle.
 * @param props.progress Collapse progress from 0 to 1.
 * @returns The title/subtitle block markup.
 */
function TitleBlock({
  heading,
  subtitle,
  progress
}: Readonly<TitleBlockProps>) {
  return (
    <div
      data-app-bar-title-block
      className='flex min-w-0 flex-1 flex-col items-start justify-center text-left'
    >
      <div className='relative flex max-w-full min-w-0 flex-col items-start'>
        <span
          data-app-bar-title
          aria-hidden='true'
          className='text-foreground max-w-full truncate text-lg font-bold'
          style={{ opacity: progress }}
        >
          {heading}
        </span>
        {subtitle ? (
          <>
            <span
              data-app-bar-expanded-subtitle
              aria-hidden='true'
              className='text-foreground pointer-events-none absolute inset-0 flex max-w-full items-center justify-start truncate overflow-hidden text-2xl font-extrabold tracking-tight text-balance whitespace-nowrap md:text-3xl'
              style={{
                opacity: 1 - progress,
                transform: `translateY(${progress * SUBTITLE_SHIFT_PX}px) scale(${1 - progress * 0.5})`
              }}
            >
              {subtitle}
            </span>
            <p
              data-app-bar-subtitle
              className='text-muted-foreground max-w-full truncate text-xs'
              style={{ opacity: progress }}
            >
              {subtitle}
            </p>
          </>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Renders the sticky page app bar with the mobile back control, mirrored
 * PageHeading title, subtitle layers, phone auth area, desktop breadcrumb
 * trail, and hub context cards.
 *
 * @param props.subtitle Optional one-line subtitle below the title.
 * @param props.parents Ordered ancestor crumbs, root first.
 * @param props.contextCards Whether to render PageContextCards; defaults to
 * true when the page has no parents.
 * @param props.showBack Whether to render the phone back control; defaults to
 * true.
 * @param props.backBehavior 'history' pops in-app history; 'up' always links
 * to the last parent; defaults to 'history'.
 * @returns The app bar followed by context cards when enabled.
 */
export function AppBar({
  subtitle,
  parents,
  contextCards,
  showBack = true,
  backBehavior = 'history'
}: Readonly<AppBarProps>) {
  const { state: authState, isLoading: isLoadingAuth } = useAuth();
  const [isScrolled, setIsScrolled] = useState(false);
  const heading = usePageHeading();
  const progress = useCollapseProgress();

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
          <div
            data-app-bar-trail-row
            className='hidden h-6 items-center gap-1 md:flex'
          >
            <AppBarTrail parents={parentCrumbs} />
          </div>
        )}
        <div data-app-bar-row className='flex h-14 items-center gap-2'>
          {showBack ? (
            <BackControl parents={parentCrumbs} backBehavior={backBehavior} />
          ) : null}
          <TitleBlock
            heading={heading}
            subtitle={subtitle}
            progress={progress}
          />
          <div className='flex shrink-0 items-center md:hidden'>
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
