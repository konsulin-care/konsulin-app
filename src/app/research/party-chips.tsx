'use client';

import { useTranslations } from '@/i18n';

/** Props of the removable chip list. */
export interface PartyChipsProps {
  /** Accessible name of the chip list. */
  readonly label: string;
  /** Selected bare ids. */
  readonly ids: readonly string[];
  /** Known display names by id; unknown ids fall back to the raw id. */
  readonly names: Readonly<Record<string, string>>;
  /** Called with the id of the removed chip. */
  readonly onRemove: (id: string) => void;
}

/**
 * Removable chips of the currently selected parties.
 *
 * Renders nothing while no id is selected.
 *
 * @param props - chip list label, selected ids, known names and remove handler
 * @returns the chip list, or null when nothing is selected
 */
export default function PartyChips({
  label,
  ids,
  names,
  onRemove
}: Readonly<PartyChipsProps>) {
  const t = useTranslations('research');
  if (ids.length === 0) return null;

  return (
    <ul aria-label={label} className='flex flex-wrap gap-2'>
      {ids.map(id => {
        const name = names[id] ?? id;
        return (
          <li
            key={id}
            className='bg-muted flex items-center gap-2 rounded-full px-3 py-1 text-sm'
          >
            <span>{name}</span>
            <button
              type='button'
              aria-label={`${t('parties.remove')} ${name}`}
              className='text-muted-foreground hover:text-foreground'
              onClick={() => onRemove(id)}
            >
              ×
            </button>
          </li>
        );
      })}
    </ul>
  );
}
