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
import { useEffect, useMemo, useState, type CSSProperties } from 'react';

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
const SUBTITLE_SHIFT_PX = 12;
const SUBTITLE_BASE_FONT_PX = 12;
const SUBTITLE_BASE_LINE_PX = 16;
const EXPANDED_SCALE_BOOST = 0.5;
const TITLE_FADE_START = 0.6;

interface SubtitleStyleProps {
  progress: number;
}

/**
 * Builds the inline morph style for the single subtitle element.
 *
 * Animates font size and line height instead of a scale transform so the
 * truncation ellipsis is computed at the rendered size and stays inside the
 * clipping box.
 *
 * @param props.progress Collapse progress from 0 to 1.
 * @returns The inline style moving, resizing, weighting and colouring the subtitle.
 */
function subtitleStyle({ progress }: SubtitleStyleProps): CSSProperties {
  const remaining = 1 - progress;
  const growth = 1 + remaining * EXPANDED_SCALE_BOOST;
  return {
    transform: `translateY(${(progress - 1) * SUBTITLE_SHIFT_PX}px)`,
    fontSize: `${SUBTITLE_BASE_FONT_PX * growth}px`,
    lineHeight: `${SUBTITLE_BASE_LINE_PX * growth}px`,
    fontWeight: Math.round(400 + remaining * 200),
    color: subtitleColor(progress)
  };
}

/**
 * Interpolates the subtitle colour from foreground to muted-foreground.
 *
 * @param progress Collapse progress from 0 to 1.
 * @returns The literal foreground token at 0, muted token at 1, colour mix between.
 */
function subtitleColor(progress: number): string {
  if (progress <= 0) return 'var(--foreground)';
  if (progress >= 1) return 'var(--muted-foreground)';
  const foregroundPercent = Math.round((1 - progress) * 100);
  return `color-mix(in oklab, var(--foreground) ${foregroundPercent}%, var(--muted-foreground))`;
}

/**
 * Computes the title opacity, delayed until the subtitle has dropped clear.
 *
 * @param progress Collapse progress from 0 to 1.
 * @returns Opacity clamped to 0 before the fade window, then linear to 1.
 */
function titleOpacity(progress: number): number {
  const span = 1 - TITLE_FADE_START;
  return Math.min(1, Math.max(0, (progress - TITLE_FADE_START) / span));
}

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
      <div className='relative flex w-full max-w-full min-w-0 flex-col items-start overflow-hidden'>
        <span
          data-app-bar-title
          aria-hidden='true'
          className='text-foreground text-bar-title max-w-full truncate'
          style={{ opacity: titleOpacity(progress) }}
        >
          {heading}
        </span>
        {subtitle ? (
          <p
            data-app-bar-subtitle
            className='max-w-full truncate text-xs'
            style={subtitleStyle({ progress })}
          >
            {subtitle}
          </p>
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
