import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import FindingPost from '../finding-post';

describe('FindingPost', () => {
  it('renders the post body as markdown together with the footer text passed in', () => {
    render(<FindingPost body={'A **first** finding.'} footer='2 days ago' />);

    const body = screen.getByTestId('finding-post-body');
    expect(body).toBeInTheDocument();
    expect(body.textContent).toBe('A first finding.');
    expect(body.querySelector('strong')).not.toBeNull();

    const footer = screen.getByTestId('finding-post-footer');
    expect(footer.textContent).toBe('2 days ago');
  });

  it('renders multiline markdown as separate paragraphs', () => {
    render(<FindingPost body={'First paragraph.\n\nSecond paragraph.'} />);

    const paragraphs = screen
      .getByTestId('finding-post-body')
      .querySelectorAll('p');
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0].textContent).toBe('First paragraph.');
    expect(paragraphs[1].textContent).toBe('Second paragraph.');
  });

  it('renders the gutter and head slots passed in', () => {
    render(
      <FindingPost
        body='Body text'
        gutter={<span data-testid='gutter-slot'>AB</span>}
        head={<h3 data-testid='head-slot'>Dr. Maya</h3>}
      />
    );

    expect(screen.getByTestId('finding-post-gutter')).toContainElement(
      screen.getByTestId('gutter-slot')
    );
    expect(screen.getByTestId('finding-post-head')).toContainElement(
      screen.getByTestId('head-slot')
    );
  });

  it('renders the thread connector only when the post is followed by another post', () => {
    const { rerender } = render(<FindingPost body='Body text' hasNext />);

    const connector = screen.getByTestId('finding-post-connector');
    expect(connector).toBeInTheDocument();
    expect(connector.className).toContain('bg-border');

    rerender(<FindingPost body='Body text' />);

    expect(
      screen.queryByTestId('finding-post-connector')
    ).not.toBeInTheDocument();
  });
});
