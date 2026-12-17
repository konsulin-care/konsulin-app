import { useTranslations } from '@/i18n';
import { useEffect } from 'react';

/**
 * Warns before leaving a page that has unsaved changes.
 *
 * While `isDirty` is true, registers a `beforeunload` handler and a
 * capture-phase document click handler that confirms in-app link navigation
 * to a different pathname. Both listeners are removed when clean or unmounted.
 *
 * @param isDirty - Whether the form currently has unsaved changes.
 */
export function useUnsavedChangesGuard(isDirty: boolean): void {
  const t = useTranslations('page-header');

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      Reflect.set(event, 'returnValue', '');
    };

    const handleClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest('a[href]');
      if (!anchor) return;
      const href = anchor.getAttribute('href');
      if (!href) return;
      const url = new URL(href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname) return;
      if (!window.confirm(t('leave_unsaved'))) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    const cleanup = () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('click', handleClick, true);
    };

    if (isDirty) {
      window.addEventListener('beforeunload', handleBeforeUnload);
      document.addEventListener('click', handleClick, true);
    }

    return cleanup;
  }, [isDirty, t]);
}
