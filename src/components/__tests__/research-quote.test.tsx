import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ResearchQuote, useResearchQuote } from '../research-quote';

/**
 * Stubs window.matchMedia with a fixed matches value.
 *
 * @param wide - Whether the md-and-up media query matches.
 */
function setWideViewport(wide: boolean): void {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: wide,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn()
    }))
  );
}

describe('useResearchQuote', () => {
  beforeEach(() => {
    document.cookie = 'NEXT_LOCALE=en; path=/';
    setWideViewport(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('draws from the researcher pool only for the Researcher role', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);

    const researcher = renderHook(() => useResearchQuote('Researcher'));
    await waitFor(() =>
      expect(researcher.result.current).toBe('Consent first.')
    );
    researcher.unmount();

    for (const roleName of [
      'Patient',
      'Practitioner',
      'Clinic Admin',
      'Guest',
      undefined
    ]) {
      const participant = renderHook(() => useResearchQuote(roleName));
      await waitFor(() =>
        expect(participant.result.current).toBe('Small answers, big map.')
      );
      participant.unmount();
    }
  });

  it('includes the long pool from the md breakpoint up', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    setWideViewport(true);

    const researcher = renderHook(() => useResearchQuote('Researcher'));
    await waitFor(() =>
      expect(researcher.result.current).toBe(
        'Every row is a person who showed up.'
      )
    );
    researcher.unmount();

    const participant = renderHook(() => useResearchQuote('Patient'));
    await waitFor(() =>
      expect(participant.result.current).toBe('Every answer is a small favour.')
    );
  });

  it('returns undefined during server rendering', () => {
    function Probe() {
      const quote = useResearchQuote('Researcher');
      return <span>{quote ?? 'none'}</span>;
    }

    expect(renderToString(<Probe />)).toContain('none');
  });
});

describe('ResearchQuote', () => {
  beforeEach(() => {
    document.cookie = 'NEXT_LOCALE=en; path=/';
    setWideViewport(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('renders the drawn quote with the lead copy classes after mount', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);

    render(<ResearchQuote roleName='Researcher' className='extra' />);
    const quote = await screen.findByTestId('research-quote');
    expect(quote).toHaveTextContent('Consent first.');
    expect(quote).toHaveClass(
      'text-muted-foreground',
      'text-lead-copy',
      'extra'
    );
  });

  it('renders nothing during server rendering', () => {
    expect(renderToString(<ResearchQuote roleName='Researcher' />)).toBe('');
  });
});
