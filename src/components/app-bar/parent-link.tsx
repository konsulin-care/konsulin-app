'use client';

import type { Crumb } from '@/components/app-bar/types';
import {
  useBackNavigation,
  type BackNavigationOptions
} from '@/components/app-bar/use-back-navigation';
import { useTranslations } from '@/i18n';
import { ChevronLeftIcon } from 'lucide-react';
import Link from 'next/link';

/** How the back control resolves its target. */
export type BackBehavior = 'history' | 'up';

interface ParentLinkProps {
  parent?: Crumb;
  parents?: readonly Crumb[];
  backBehavior?: BackBehavior;
}

const BACK_CONTROL_CLASSNAME =
  'text-foreground relative inline-flex size-11 shrink-0 items-center justify-center rounded-full md:hidden';

/**
 * Resolves the crumbs passed to the back navigation hook.
 *
 * @param props.parent Optional single parent crumb.
 * @param props.parents Optional ordered parent crumbs.
 * @returns The ordered crumbs, or an empty list.
 */
function resolveCrumbs(
  parent: Crumb | undefined,
  parents: readonly Crumb[] | undefined
): readonly Crumb[] {
  if (parents !== undefined) return parents;
  return parent === undefined ? [] : [parent];
}

/**
 * Renders the phone-only 44px back control. It pops in-app history when
 * available and otherwise links up to the last parent or '/'.
 *
 * @param props.parent Optional single parent crumb.
 * @param props.parents Optional ordered parent crumbs, root first.
 * @param props.backBehavior 'history' pops in-app history; 'up' always links
 * to the last parent.
 * @returns The back button or up link with a chevron icon.
 */
export function ParentLink({
  parent,
  parents,
  backBehavior = 'history'
}: Readonly<ParentLinkProps>) {
  const t = useTranslations('page-header');
  const crumbs = resolveCrumbs(parent, parents);
  const lastParent = crumbs.at(-1);
  const options: BackNavigationOptions = {
    alwaysUp: backBehavior === 'up'
  };
  const navigation = useBackNavigation(crumbs, options);

  if (navigation.kind === 'back') {
    return (
      <button
        type='button'
        onClick={navigation.onClick}
        aria-label={t('go_back')}
        className={BACK_CONTROL_CLASSNAME}
      >
        <ChevronLeftIcon className='size-5 shrink-0' aria-hidden='true' />
      </button>
    );
  }

  const label =
    lastParent?.label === undefined
      ? t('go_back')
      : t('back_to', { label: lastParent.label });

  return (
    <Link
      href={navigation.href}
      aria-label={label}
      className={BACK_CONTROL_CLASSNAME}
    >
      <ChevronLeftIcon className='size-5 shrink-0' aria-hidden='true' />
    </Link>
  );
}

/** Alias for the app-bar back control. */
export { ParentLink as BackControl };
