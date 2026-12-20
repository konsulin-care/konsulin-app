import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Badge } from '../badge';

describe('Badge', () => {
  it('renders the secondary variant with the accent tint', () => {
    render(<Badge variant='secondary'>Secondary</Badge>);

    const badge = screen.getByText('Secondary');
    expect(badge.className).toContain('bg-accent');
    expect(badge.className).toContain('text-accent-foreground');
    expect(badge.className).not.toContain('bg-secondary');
  });

  it('renders the due variant with the deep turquoise ring', () => {
    render(<Badge variant='due'>Due</Badge>);

    const badge = screen.getByText('Due');
    expect(badge.className).toContain('bg-card');
    expect(badge.className).toContain('ring-1');
    expect(badge.className).toContain('ring-turquoise-deep');
  });

  it('renders the neutral variant with the muted background', () => {
    render(<Badge variant='neutral'>Neutral</Badge>);

    const badge = screen.getByText('Neutral');
    expect(badge.className).toContain('bg-muted');
    expect(badge.className).toContain('text-charcoal-700');
  });

  it('renders the accent variant with the accent tint', () => {
    render(<Badge variant='accent'>Accent</Badge>);

    const badge = screen.getByText('Accent');
    expect(badge.className).toContain('bg-accent');
    expect(badge.className).toContain('text-accent-foreground');
  });

  it('renders the warning variant with the warning tint', () => {
    render(<Badge variant='warning'>Warning</Badge>);

    const badge = screen.getByText('Warning');
    expect(badge.className).toContain('bg-warning-tint');
    expect(badge.className).toContain('text-warning-deep');
  });

  it('sizes to its content without wrapping', () => {
    render(<Badge>Pill</Badge>);

    const badge = screen.getByText('Pill');
    expect(badge.className).toContain('w-fit');
    expect(badge.className).toContain('whitespace-nowrap');
  });
});
