'use client';

import { resolveMode, useFab } from '@/context/fabContext';
import { useTranslations } from '@/i18n';
import { cn } from '@/lib/utils';
import { Trash2, X } from 'lucide-react';
import type {
  ActionConfig,
  MenuAction,
  SecondaryAction,
  SelectionConfig
} from './fab/types';
import { useScrollHide } from './fab/use-scroll-hide';
import { Button } from './ui/button';

const BAR_CLASS =
  'fixed right-6 bottom-[calc(1.5rem+env(safe-area-inset-bottom))] z-50 flex items-center justify-end gap-2 transition-all duration-300 md:sticky md:inset-x-auto md:bottom-0 md:z-20 md:mt-auto md:flex md:border-t md:border-border md:bg-background/80 md:px-4 md:py-3 md:pb-[calc(env(safe-area-inset-bottom)+0.75rem)] md:backdrop-blur';

const HIDDEN_BAR_CLASS = `${BAR_CLASS} hidden md:flex`;

const VISIBLE_BAR_CLASS = `${BAR_CLASS} flex`;

const FLOATING_VISIBLE_CLASS =
  'translate-y-0 opacity-100 md:pointer-events-auto md:translate-y-0 md:opacity-100';

const FLOATING_HIDDEN_CLASS =
  'pointer-events-none translate-y-[100px] opacity-0 md:pointer-events-auto md:translate-y-0 md:opacity-100';

const CIRCULAR_SECONDARY_CLASS =
  'flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-lg transition-colors hover:bg-muted md:h-11 md:w-auto md:gap-2 md:rounded-full md:border-0 md:bg-transparent md:px-3 md:shadow-none';

const DESTRUCTIVE_PILL_CLASS =
  'bg-destructive text-destructive-foreground flex h-14 shrink-0 items-center justify-center gap-2 rounded-full border-0 px-6 text-sm font-semibold shadow-lg transition-colors hover:brightness-90 md:h-12 md:px-5 md:shadow-none';

/**
 * Runs an action unless it is disabled or already saving and swallows
 * rejections so a failed save never surfaces as an unhandled promise.
 *
 * @param config - Action configuration from the FAB state
 */
function runGuarded(config: ActionConfig): void {
  if (config.disabled || config.isSaving) {
    return;
  }
  invokeGuarded(config.onAction);
}

/**
 * Invokes an action and swallows rejections so a failed save never surfaces as
 * an unhandled promise.
 *
 * @param action - Action handler to invoke
 */
function invokeGuarded(action: () => void | Promise<void>): void {
  // skipcq: JS-0098 - fire-and-forget action with handled rejection
  void Promise.resolve(action()).catch(() => {
    /* handled */
  });
}

/** Ghost/circular buttons rendered left of the primary action. */
function SecondaryButtons({
  actions
}: Readonly<{ actions: readonly SecondaryAction[] }>) {
  return (
    <>
      {actions.map(action => (
        <button
          key={action.label}
          type='button'
          aria-label={action.label}
          onClick={() => invokeGuarded(action.onAction)}
          className={CIRCULAR_SECONDARY_CLASS}
        >
          <action.icon className='h-5 w-5 shrink-0' />
          <span className='hidden md:inline'>{action.label}</span>
        </button>
      ))}
    </>
  );
}

/** Primary action button with icon, label and optional saving spinner. */
function ActionButton({ config }: Readonly<{ config: ActionConfig }>) {
  const isDisabled = config.disabled === true;
  const isSaving = config.isSaving === true;
  const label = config.barLabel ?? config.label;

  return (
    <Button
      type='button'
      variant='action'
      onClick={() => runGuarded(config)}
      disabled={isDisabled || isSaving}
      className={cn(
        'h-14 rounded-full px-6 shadow-lg md:h-12 md:px-5 md:shadow-none',
        isDisabled && 'bg-muted text-charcoal-700 cursor-not-allowed'
      )}
    >
      {config.icon && <config.icon className='h-5 w-5 shrink-0' />}
      {label && <span>{label}</span>}
      {config.isSaving && (
        <span
          data-testid='content-action-spinner'
          aria-hidden='true'
          className='h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent'
        />
      )}
    </Button>
  );
}

/** Selection-mode buttons: circular cancel escape hatch then destructive pill. */
function SelectionButtons({ config }: Readonly<{ config: SelectionConfig }>) {
  const t = useTranslations('page-header');

  return (
    <>
      <button
        type='button'
        aria-label={t('cancel_selection')}
        onClick={config.onCancel}
        className={CIRCULAR_SECONDARY_CLASS}
      >
        <X className='h-5 w-5 shrink-0' />
        <span className='hidden md:inline'>{t('cancel_selection')}</span>
      </button>
      <button
        type='button'
        onClick={config.onDelete}
        className={DESTRUCTIVE_PILL_CLASS}
      >
        <Trash2 className='h-5 w-5 shrink-0' />
        <span>{t('delete_count', { count: config.count })}</span>
      </button>
    </>
  );
}

/** Menu-mode buttons: one borderless ghost button per configured action. */
function MenuButtons({
  actions,
  onAction
}: Readonly<{
  actions: readonly MenuAction[];
  onAction: (action: MenuAction) => void;
}>) {
  return (
    <>
      {actions.map(action => (
        <button
          key={action.label}
          type='button'
          onClick={() => onAction(action)}
          className='bg-card text-foreground hover:bg-muted border-border flex h-14 items-center justify-center gap-2 rounded-full border px-4 text-sm font-medium shadow-lg transition-colors md:h-11 md:border-0 md:bg-transparent md:shadow-none'
        >
          <action.icon className='h-5 w-5 shrink-0' />
          <span className='hidden md:inline'>{action.label}</span>
        </button>
      ))}
    </>
  );
}

/**
 * Action bar floating at the FAB position on mobile and sticking to the bottom
 * of the main content area from the md breakpoint. Renders nothing when idle.
 *
 * @returns The action bar region, or null when the FAB state is idle
 */
export default function ContentActionBar() {
  const { state } = useFab();
  const mode = resolveMode(state);
  const isVisible = useScrollHide(false);
  const t = useTranslations('page-header');

  if (mode.type === 'idle') {
    return null;
  }

  const showsOnMobile =
    mode.type === 'selection' ||
    (mode.type === 'action' && (mode.config.secondary?.length ?? 0) > 0);

  return (
    <section
      aria-label={t('page_actions')}
      data-slot='content-action-bar'
      className={cn(
        showsOnMobile ? VISIBLE_BAR_CLASS : HIDDEN_BAR_CLASS,
        isVisible ? FLOATING_VISIBLE_CLASS : FLOATING_HIDDEN_CLASS
      )}
    >
      {mode.type === 'action' && (
        <>
          {mode.config.secondary && (
            <SecondaryButtons actions={mode.config.secondary} />
          )}
          <ActionButton config={mode.config} />
        </>
      )}
      {mode.type === 'selection' && <SelectionButtons config={mode.config} />}
      {mode.type === 'menu' && (
        <MenuButtons
          actions={mode.config.actions}
          onAction={action => {
            // skipcq: JS-0098 - fire-and-forget action with handled rejection
            void Promise.resolve(action.onAction()).catch(() => {
              /* handled */
            });
          }}
        />
      )}
    </section>
  );
}
