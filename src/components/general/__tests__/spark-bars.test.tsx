import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import SparkBars from '../spark-bars';

describe('SparkBars', () => {
  it('renders one bar per value, scaled so the largest fills the track height', () => {
    render(<SparkBars values={[2, 5, 1, 4]} />);

    const bars = screen.getAllByTestId('spark-bar');
    expect(bars).toHaveLength(4);
    expect(bars[1]).toHaveStyle({ height: '100%' });
    expect(bars[0]).toHaveStyle({ height: '40%' });
    expect(bars[2]).toHaveStyle({ height: '20%' });
    expect(bars[3]).toHaveStyle({ height: '80%' });
  });

  it('renders no bars when every value is zero', () => {
    render(<SparkBars values={[0, 0, 0]} />);

    expect(screen.queryAllByTestId('spark-bar')).toHaveLength(0);
  });

  it('is decorative for assistive technology', () => {
    render(<SparkBars values={[1, 3]} />);

    expect(screen.getByTestId('spark-bars')).toHaveAttribute(
      'aria-hidden',
      'true'
    );
  });
});
