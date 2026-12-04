import type { AvailabilityEditorProps, DayOfWeek } from '@/types/availability';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AvailabilityEditor from '../availability-editor';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

const emptyWeekly = {
  0: {},
  1: {},
  2: {},
  3: {},
  4: {},
  5: {},
  6: {}
} as unknown as AvailabilityEditorProps['weeklyAvailability'];

/**
 * Builds editor props with overridable fields.
 *
 * @param overrides - Props to override on the default set.
 * @returns Props accepted by AvailabilityEditor.
 */
function makeProps(
  overrides: Partial<AvailabilityEditorProps> = {}
): AvailabilityEditorProps {
  return {
    selectedDay: 0,
    weeklyAvailability: emptyWeekly,
    organizations: [],
    onAddTimeRange: vi.fn(),
    onDeleteTimeRange: vi.fn(),
    onUpdateTimeRange: vi.fn(),
    ...overrides
  };
}

describe('AvailabilityEditor', () => {
  it('renders the day availability copy with the selected day name', () => {
    const days: DayOfWeek[] = [0, 3, 6];
    const names = ['Monday', 'Thursday', 'Sunday'];

    days.forEach((selectedDay, index) => {
      render(<AvailabilityEditor {...makeProps({ selectedDay })} />);

      expect(
        screen.getByRole('heading', {
          level: 2,
          name: `${names[index]} Availability`
        })
      ).toBeInTheDocument();
    });
  });

  it('renders the no-locations copy when no organization is given', () => {
    render(<AvailabilityEditor {...makeProps()} />);

    expect(
      screen.getByText('No practice locations configured')
    ).toBeInTheDocument();
  });
});
