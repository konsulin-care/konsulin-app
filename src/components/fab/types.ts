import type { ComponentType } from 'react';

export interface SecondaryAction {
  /** Visible label and accessible name of the secondary action. */
  label: string;
  /** Icon rendered before the label. */
  icon: ComponentType<{ className?: string }>;
  onAction: () => void | Promise<void>;
}

export interface ActionConfig {
  /** Label rendered on the FAB action button. Omit for an icon-only FAB. */
  label?: string;
  /**
   * Label used by the sticky content action bar on wide viewports when the
   * FAB itself stays icon-only. Falls back to `label` when absent.
   */
  barLabel?: string;
  onAction: () => void | Promise<void>;
  icon?: ComponentType<{ className?: string }>;
  disabled?: boolean;
  isSaving?: boolean;
  variant?: FabVariant;
  /**
   * Outline actions rendered left of the primary. When present the action bar
   * is also shown on narrow viewports.
   */
  secondary?: SecondaryAction[];
}

export interface SelectionConfig {
  count: number;
  onDelete: () => void;
  onCancel: () => void;
}

export interface MenuAction {
  label: string;
  icon: ComponentType<{ className?: string }>;
  onAction: () => void | Promise<void>;
}

export interface MenuConfig {
  icon: ComponentType<{ className?: string }>;
  actions: readonly MenuAction[];
}

export interface Pill {
  label: string;
  icon: ComponentType<{ className?: string }>;
  delay: number;
  action: PillAction;
  href?: string;
  /**
   * When false, the pill is hidden from the sidebar navigation but stays
   * available in the mobile FAB speed dial. Undefined means visible.
   */
  sidebar?: boolean;
}

export type PillAction =
  | 'navigate'
  | 'get-recommendation'
  | 'register-practitioner'
  | 'add-location'
  | 'add-assessment'
  | 'register-research';

export type FabVariant = 'primary' | 'danger' | 'secondary' | 'ghost';

/** @deprecated Use MenuAction instead */
export type CustomAction = MenuAction;

export type ResolvedMode =
  | { type: 'selection'; config: SelectionConfig }
  | { type: 'action'; config: ActionConfig }
  | { type: 'menu'; config: MenuConfig }
  | { type: 'idle' };
