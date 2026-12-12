import AppDrawer from '@/components/ui/app-drawer';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Combobox, { type ComboboxOption } from '../combobox';
import {
  mockLocale,
  PROVINCES,
  renderCombobox,
  renderMultiCombobox,
  stubDesktopViewport,
  stubMobileViewport,
  TWO_OPTIONS
} from './combobox-test-fixtures';

// Locale setup lives in the shared mocks file.
vi.mock('@/i18n', async () =>
  (await import('./combobox-test-mocks')).comboboxI18nMockFactory()
);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Combobox (localized labels)', () => {
  beforeEach(() => {
    mockLocale.current = 'en';
  });

  it.each([
    { locale: 'en', expected: 'Loading...' },
    { locale: 'id', expected: 'Memuat...' }
  ])(
    'shows the localized loading label in the trigger under $locale',
    ({ locale, expected }) => {
      mockLocale.current = locale;
      renderCombobox({ loading: true });

      expect(screen.getByRole('combobox')).toHaveTextContent(expected);
    }
  );

  it.each([
    { locale: 'en', expected: 'No results found.' },
    { locale: 'id', expected: 'Tidak ada hasil.' }
  ])(
    'shows the localized empty message when nothing matches under $locale',
    async ({ locale, expected }) => {
      mockLocale.current = locale;
      renderCombobox();

      fireEvent.click(screen.getByRole('combobox'));
      const input = await waitFor(() =>
        screen.getByPlaceholderText('Select province')
      );
      fireEvent.change(input, { target: { value: 'zzz' } });

      await waitFor(() => {
        expect(screen.getByText(expected)).toBeInTheDocument();
      });
    }
  );
});

describe('Combobox (desktop popover)', () => {
  it('renders the popover variant when (max-width: 767px) does not match', async () => {
    stubDesktopViewport();
    renderCombobox();

    fireEvent.click(screen.getByRole('combobox'));

    await waitFor(() => {
      expect(
        screen.queryByTestId('combobox-sheet-input-header')
      ).not.toBeInTheDocument();
      expect(
        screen.getByPlaceholderText('Select province')
      ).toBeInTheDocument();
      expect(screen.getByText('DKI Jakarta')).toBeInTheDocument();
    });
  });

  it('renders the placeholder in the trigger when nothing is selected', () => {
    renderCombobox();

    expect(screen.getByRole('combobox')).toHaveTextContent('Select province');
  });

  it('keeps role=combobox and aria-expanded on the trigger', () => {
    renderCombobox();

    const trigger = screen.getByRole('combobox');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens a popover with a search input and all options', async () => {
    renderCombobox();

    fireEvent.click(screen.getByRole('combobox'));

    await waitFor(() => {
      expect(
        screen.getByPlaceholderText('Select province')
      ).toBeInTheDocument();
      expect(screen.getByText('DKI Jakarta')).toBeInTheDocument();
      expect(screen.getByText('Jawa Barat')).toBeInTheDocument();
    });
  });

  it('filters options by name when typing', async () => {
    renderCombobox();

    fireEvent.click(screen.getByRole('combobox'));
    const input = await waitFor(() =>
      screen.getByPlaceholderText('Select province')
    );
    fireEvent.change(input, { target: { value: 'Jawa' } });

    await waitFor(() => {
      expect(screen.getByText('Jawa Barat')).toBeInTheDocument();
      expect(screen.queryByText('DKI Jakarta')).not.toBeInTheDocument();
    });
  });

  it('filters by searchText (e.g. code) when provided', async () => {
    render(
      <Combobox
        options={[
          {
            code: '103T00000X',
            name: 'Psychologist',
            searchText: '103T00000X Psychologist'
          },
          {
            code: '2084P0800X',
            name: 'Psychiatry Physician',
            searchText: '2084P0800X Psychiatry Physician'
          }
        ]}
        value=''
        onSelect={vi.fn()}
        placeholder='Select specialty'
      />
    );

    fireEvent.click(screen.getByRole('combobox'));
    const input = await waitFor(() =>
      screen.getByPlaceholderText('Select specialty')
    );
    fireEvent.change(input, { target: { value: '103T' } });

    await waitFor(() => {
      expect(screen.getByText('Psychologist')).toBeInTheDocument();
      expect(
        screen.queryByText('Psychiatry Physician')
      ).not.toBeInTheDocument();
    });
  });

  it('renders group headings in the popover', async () => {
    render(
      <Combobox
        options={[
          { code: 'a', name: 'Option A', group: 'Group One' },
          { code: 'b', name: 'Option B', group: 'Group One' },
          { code: 'c', name: 'Option C', group: 'Group Two' },
          { code: 'd', name: 'Option D' }
        ]}
        value=''
        onSelect={vi.fn()}
        placeholder='Select items'
      />
    );

    fireEvent.click(screen.getByRole('combobox'));

    await waitFor(() => {
      expect(screen.getByText('Group One')).toBeInTheDocument();
      expect(screen.getByText('Group Two')).toBeInTheDocument();
      expect(screen.getByText('Option D')).toBeInTheDocument();
    });
  });

  it('selects an option and closes the popover on pick', async () => {
    const onSelect = vi.fn();
    renderCombobox({ onSelect });

    fireEvent.click(screen.getByRole('combobox'));
    fireEvent.click(await waitFor(() => screen.getByText('DKI Jakarta')));

    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ code: '31', name: 'DKI Jakarta' })
    );
    await waitFor(() => {
      expect(screen.getByRole('combobox')).toHaveAttribute(
        'aria-expanded',
        'false'
      );
    });
  });

  it('toggles multi-select values without closing the popover', async () => {
    const onSelect = vi.fn();
    renderMultiCombobox(onSelect);

    // The cmdk search input also exposes role=combobox once open, so keep a
    // reference to the trigger button for assertions while the list is open.
    const trigger = screen.getByRole('combobox');
    fireEvent.click(trigger);
    fireEvent.click(await waitFor(() => screen.getByText('Option A')));

    expect(onSelect).toHaveBeenCalledWith(['a']);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
  });
});

describe('Combobox trigger text', () => {
  it('shows the placeholder instead of joined names in multiple mode', () => {
    render(
      <Combobox
        multiple
        options={TWO_OPTIONS}
        value={['a', 'b']}
        onSelect={vi.fn()}
        placeholder='Select items'
      />
    );

    const trigger = screen.getByRole('combobox');
    expect(trigger).toHaveTextContent('Select items');
    expect(trigger).not.toHaveTextContent('Option A');
    expect(trigger).not.toHaveTextContent('Option B');
  });

  it('shows the summary text in multiple mode when provided', () => {
    render(
      <Combobox
        multiple
        options={TWO_OPTIONS}
        value={['a', 'b']}
        onSelect={vi.fn()}
        placeholder='Select items'
        summary='2 selected'
      />
    );

    const trigger = screen.getByRole('combobox');
    expect(trigger).toHaveTextContent('2 selected');
    expect(trigger).not.toHaveTextContent('Select items');
    expect(trigger).not.toHaveTextContent('Option A');
  });

  it('still shows the selected option name in single mode', () => {
    renderCombobox({ value: '31' });

    expect(screen.getByRole('combobox')).toHaveTextContent('DKI Jakarta');
  });

  it('uses h-11 for the multi trigger and keeps h-[56px] for single', () => {
    const { unmount } = render(
      <Combobox
        multiple
        options={TWO_OPTIONS}
        value={[]}
        onSelect={vi.fn()}
        placeholder='Select items'
      />
    );
    expect(screen.getByRole('combobox').className).toContain('h-11');
    unmount();

    renderCombobox();
    expect(screen.getByRole('combobox').className).toContain('h-[56px]');
  });
});

describe('Combobox (mobile sheet)', () => {
  beforeEach(() => {
    stubMobileViewport();
  });

  it('renders a sheet with a pinned search input instead of a popover', async () => {
    renderCombobox();

    fireEvent.click(screen.getByRole('combobox'));

    await waitFor(() => {
      expect(
        screen.getByTestId('combobox-sheet-input-header')
      ).toBeInTheDocument();
      expect(
        screen.getByPlaceholderText('Select province')
      ).toBeInTheDocument();
      expect(screen.getByText('DKI Jakarta')).toBeInTheDocument();
    });
  });

  it('keeps the search input inside the pinned header above the list', async () => {
    renderCombobox();

    fireEvent.click(screen.getByRole('combobox'));

    await waitFor(() => {
      const header = screen.getByTestId('combobox-sheet-input-header');
      expect(header.querySelector('input')).not.toBeNull();
      expect(document.querySelector('[cmdk-list]')).not.toBeNull();
    });
  });

  it('keeps role=combobox and aria-expanded on the trigger in sheet mode', async () => {
    renderCombobox();

    const trigger = screen.getByRole('combobox');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(trigger);
    await waitFor(() => {
      expect(trigger).toHaveAttribute('aria-expanded', 'true');
    });
  });

  it('closes the sheet on single select', async () => {
    const onSelect = vi.fn();
    renderCombobox({ onSelect });

    fireEvent.click(screen.getByRole('combobox'));
    fireEvent.click(await waitFor(() => screen.getByText('DKI Jakarta')));

    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ code: '31' })
    );
    await waitFor(() => {
      expect(screen.getByRole('combobox')).toHaveAttribute(
        'aria-expanded',
        'false'
      );
    });
  });

  it('keeps the sheet open for multi-select toggling', async () => {
    const onSelect = vi.fn();
    renderMultiCombobox(onSelect);

    const trigger = screen.getByRole('combobox');
    fireEvent.click(trigger);
    fireEvent.click(await waitFor(() => screen.getByText('Option A')));

    expect(onSelect).toHaveBeenCalledWith(['a']);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
  });

  it('suspends the host AppDrawer while the sheet is open and restores it on close', async () => {
    render(
      <AppDrawer open onClose={vi.fn()} title='Address' description='Edit'>
        <Combobox
          options={PROVINCES}
          value=''
          onSelect={vi.fn()}
          placeholder='Select province'
        />
      </AppDrawer>
    );

    expect(screen.getByText('Address')).toBeInTheDocument();
    expect(document.querySelector('[data-suspended="true"]')).toBeNull();

    fireEvent.click(screen.getByRole('combobox'));

    await waitFor(() => {
      expect(
        screen.getByTestId('combobox-sheet-input-header')
      ).toBeInTheDocument();
      // The host panel is hidden but its children stay mounted.
      expect(document.querySelector('[data-suspended="true"]')).not.toBeNull();
      expect(screen.getByText('Address')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('DKI Jakarta'));

    await waitFor(() => {
      expect(document.querySelector('[data-suspended="true"]')).toBeNull();
      expect(screen.getByText('Address')).toBeInTheDocument();
    });
  });

  it('suspends nothing when the sheet has no host AppDrawer', async () => {
    renderCombobox();

    fireEvent.click(screen.getByRole('combobox'));

    await waitFor(() => {
      expect(
        screen.getByTestId('combobox-sheet-input-header')
      ).toBeInTheDocument();
      expect(document.querySelector('[data-suspended]')).toBeNull();
    });
  });
});

// ---------------------------------------------------------------------------
// Quick-pick whitespace edge case (cmdk trims values before filter)
// ---------------------------------------------------------------------------

describe('Combobox quick-pick filter with whitespace', () => {
  it('shows quick picks even when itemFilterValue returns values with trailing whitespace', async () => {
    // cmdk trims values before calling filter, so if itemFilterValue returns
    // 'PHQ-2 ', the filter receives 'PHQ-2'. The map must also store trimmed
    // keys to match.
    const options: readonly ComboboxOption[] = [
      { code: 'phq2', name: 'PHQ-2', searchText: 'PHQ-2 depression ' },
      { code: 'gad7', name: 'GAD-7', searchText: 'GAD-7 anxiety ' }
    ];
    const quickOptions = [options[0]]; // PHQ-2 as quick pick

    // itemFilterValue returns searchText with trailing whitespace
    const itemFilterValue = (option: ComboboxOption) =>
      option.searchText ?? option.name;

    render(
      <Combobox
        options={options}
        quickOptions={quickOptions}
        value=''
        onSelect={vi.fn()}
        placeholder='Select questionnaire'
        itemFilterValue={itemFilterValue}
      />
    );

    fireEvent.click(screen.getByRole('combobox'));

    await waitFor(() => {
      // PHQ-2 should appear as a quick pick (empty search)
      expect(screen.getByText('PHQ-2')).toBeInTheDocument();
      // GAD-7 should also render (all items show when search is empty)
      expect(screen.getByText('GAD-7')).toBeInTheDocument();
    });

    // Type a search term to trigger filtering (cmdk calls filter here)
    const input = screen.getByPlaceholderText('Select questionnaire');
    fireEvent.change(input, { target: { value: 'PHQ' } });

    await waitFor(() => {
      // PHQ-2 matches the search; GAD-7 does not
      expect(screen.getByText('PHQ-2')).toBeInTheDocument();
      expect(screen.queryByText('GAD-7')).not.toBeInTheDocument();
    });
  });
});
