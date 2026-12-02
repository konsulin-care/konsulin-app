import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ScoreGauge, type GaugeBand } from '../score-gauge';

const BANDS: GaugeBand[] = [
  { id: 'low', min: 0, max: 3, label: 'Low' },
  { id: 'elevated', min: 3, max: 6, label: 'Elevated' }
];

describe('ScoreGauge', () => {
  it('sizes each band segment by its range and only marks the active band', () => {
    render(
      <ScoreGauge
        value={4}
        min={0}
        max={6}
        bands={BANDS}
        activeBandId='elevated'
      />
    );

    const segments = screen.getAllByTestId('score-gauge-band');
    expect(segments).toHaveLength(2);
    expect(segments[0]).toHaveAttribute('data-band-id', 'low');
    expect(segments[0]).toHaveStyle({ width: '50%' });
    expect(segments[1]).toHaveAttribute('data-band-id', 'elevated');
    expect(segments[1]).toHaveStyle({ width: '50%' });

    expect(segments[0]).toHaveAttribute('data-active', 'false');
    expect(segments[1]).toHaveAttribute('data-active', 'true');
  });

  it('fills to the clamped value fraction with the gauge animation classes', () => {
    render(
      <ScoreGauge
        value={9}
        min={0}
        max={6}
        bands={BANDS}
        activeBandId='elevated'
      />
    );

    const fill = screen.getByTestId('score-gauge-fill');
    expect(fill).toHaveStyle({ width: '100%' });
    expect(fill).toHaveAttribute('data-fraction', '1');
    expect(fill).toHaveClass('animate-gauge-fill');
    expect(fill).toHaveClass('motion-reduce:animate-none');
  });

  it('renders a single track without band segments when no bands are given', () => {
    render(<ScoreGauge value={3} min={0} max={6} />);

    expect(screen.getByTestId('score-gauge')).toBeInTheDocument();
    expect(screen.queryAllByTestId('score-gauge-band')).toHaveLength(0);
    expect(screen.getByTestId('score-gauge-fill')).toHaveStyle({
      width: '50%'
    });
  });
});
