import type { FabVariant } from './types';

/**
 * Shared class map for FAB and content action bar variants.
 * Keeps the action surfaces visually identical across layouts.
 */
export const actionVariantStyles: Record<FabVariant, string> = {
  primary:
    'bg-secondary text-secondary-foreground border-turquoise-deep border hover:brightness-90',
  danger: 'bg-destructive text-destructive-foreground hover:brightness-90',
  secondary: 'bg-card text-foreground border-border border hover:bg-muted',
  ghost: 'bg-transparent text-muted-foreground hover:bg-muted'
};
