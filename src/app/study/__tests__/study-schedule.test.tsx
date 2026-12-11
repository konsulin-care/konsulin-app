import { formatBatchDate } from '@/utils/format-batch-date';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { StudySchedule } from '../study-schedule';

vi.mock('@/i18n', async () =>
  (await import('@/__tests__/mocks/i18n-mock')).i18nMockFactory()
);

describe('StudySchedule', () => {
  it('skips an undated batch and keeps the following batch number', () => {
    render(
      <StudySchedule
        batches={[
          { start: '', end: '' },
          { start: '2026-02-01', end: '2026-02-28' }
        ]}
      />
    );

    expect(screen.queryByTestId('schedule-row-0')).toBeNull();
    const row = screen.getByTestId('schedule-row-1');
    expect(row).toHaveTextContent(/^2\s/);
    expect(row).toHaveTextContent(formatBatchDate('2026-02-01', 'id'));
    expect(row).toHaveTextContent(formatBatchDate('2026-02-28', 'id'));
  });

  it('renders no schedule section when every batch is undated', () => {
    render(<StudySchedule batches={[{ start: '', end: '' }]} />);

    expect(screen.queryByText('Schedule')).toBeNull();
    expect(screen.queryByTestId('schedule-row-0')).toBeNull();
  });
});
