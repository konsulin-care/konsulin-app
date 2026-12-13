import { formatBatchDate } from '@/utils/format-batch-date';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { StudySchedule } from '../study-schedule';

vi.mock('@/i18n', async () =>
  (await import('@/__tests__/mocks/i18n-mock')).i18nMockFactory()
);

/** Three consecutive batches around the frozen reference day. */
const BATCHES = [
  { start: '2026-01-01', end: '2026-01-31' },
  { start: '2026-02-01', end: '2026-02-28' },
  { start: '2026-03-01', end: '2026-03-31' }
];

const TODAY = '2026-02-15';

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
    expect(row).toHaveTextContent('2');
    expect(row).toHaveTextContent(formatBatchDate('2026-02-01', 'id'));
    expect(row).toHaveTextContent(formatBatchDate('2026-02-28', 'id'));
  });

  it('renders no schedule section when every batch is undated', () => {
    render(<StudySchedule batches={[{ start: '', end: '' }]} />);

    expect(screen.queryByText('Schedule')).toBeNull();
    expect(screen.queryByTestId('schedule-row-0')).toBeNull();
  });

  it('marks rows done, now or upcoming relative to today', () => {
    render(<StudySchedule batches={BATCHES} today={TODAY} />);

    const done = screen.getByTestId('schedule-row-0');
    expect(done).toHaveTextContent('Done');
    expect(done).not.toHaveAttribute('aria-current');

    const now = screen.getByTestId('schedule-row-1');
    expect(now).toHaveAttribute('aria-current', 'step');
    expect(now).toHaveTextContent(/Now · closes/);
    expect(now).toHaveTextContent(formatBatchDate('2026-02-28', 'id'));
    const ping = now.querySelector('.animate-ping');
    expect(ping).not.toBeNull();
    expect(ping?.className).toContain('motion-reduce:animate-none');

    const upcoming = screen.getByTestId('schedule-row-2');
    expect(upcoming).toHaveTextContent('Upcoming');
    expect(upcoming).not.toHaveAttribute('aria-current');
  });

  it('hides past batches behind a toggle showing their count', () => {
    render(<StudySchedule batches={BATCHES} today={TODAY} />);

    const past = screen.getByTestId('schedule-row-0');
    expect(past.closest('[hidden]')).not.toBeNull();

    const toggle = screen.getByRole('button', { name: /past batch/ });

    fireEvent.click(toggle);

    expect(screen.getByTestId('schedule-row-0').closest('[hidden]')).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Hide past batches' })
    ).toBeTruthy();
  });

  it('shows the batch count and the overall month range in the header', () => {
    render(<StudySchedule batches={BATCHES} today={TODAY} />);

    expect(screen.getByText('3 rounds · Jan–Mar 2026')).toBeInTheDocument();
  });
});
