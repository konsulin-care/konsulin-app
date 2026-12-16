import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ContentWraper from '../content-wraper';

describe('ContentWraper', () => {
  it('renders without a negative top margin, top border or rounded bottom corners', () => {
    const { container } = render(
      <ContentWraper>
        <p>content</p>
      </ContentWraper>
    );

    const root = container.firstElementChild;
    expect(root).not.toBeNull();
    expect(root).not.toHaveClass('mt-[-24px]');
    expect(root).not.toHaveClass('border-t');
    expect(root).not.toHaveClass('rounded-b-[16px]');
  });

  it('keeps bg-background, min-h-screen and bottom padding and merges an extra className', () => {
    const { container } = render(
      <ContentWraper className='custom-class'>
        <p>content</p>
      </ContentWraper>
    );

    const root = container.firstElementChild;
    expect(root).toHaveClass('bg-background');
    expect(root).toHaveClass('min-h-screen');
    expect(root).toHaveClass('pb-20');
    expect(root).toHaveClass('md:pb-8');
    expect(root).toHaveClass('custom-class');
  });

  it('uses overflow-x-clip and not overflow-x-hidden', () => {
    const { container } = render(
      <ContentWraper>
        <p>content</p>
      </ContentWraper>
    );
    const root = container.firstElementChild;
    expect(root).toHaveClass('overflow-x-clip');
    expect(root).not.toHaveClass('overflow-x-hidden');
  });

  it('renders its children', () => {
    render(
      <ContentWraper>
        <p>content</p>
      </ContentWraper>
    );
    expect(screen.getByText('content')).toBeInTheDocument();
  });
});
