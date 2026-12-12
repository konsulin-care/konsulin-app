import {
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react';
import { type ReactNode, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AsyncCombobox, { type AsyncComboboxOption } from '../async-combobox';

const ACME: AsyncComboboxOption = {
  id: 'acme',
  label: 'Acme Corp',
  description: 'Jakarta, Indonesia'
};
const BETA: AsyncComboboxOption = {
  id: 'beta',
  label: 'Beta Health',
  description: 'Bandung, Indonesia'
};

/** Build `count` remote results named `Result 1..n`. */
function makeResults(count: number): AsyncComboboxOption[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `r${index + 1}`,
    label: `Result ${index + 1}`
  }));
}

interface HarnessProps {
  readonly options: readonly AsyncComboboxOption[];
  readonly initialSelected?: readonly AsyncComboboxOption[];
  readonly multiple?: boolean;
  readonly hint?: string;
  readonly maxResults?: number;
  readonly footer?: ReactNode;
  readonly onSelect?: (option: AsyncComboboxOption) => void;
  readonly onRemove?: (id: string) => void;
}

/**
 * Stateful wrapper so picks update `selected` exactly like a real form field.
 *
 * @param props - Options, initial selection and spies.
 * @returns The rendered combobox harness.
 */
function Harness({
  options,
  initialSelected = [],
  multiple = false,
  hint,
  maxResults,
  footer,
  onSelect,
  onRemove
}: HarnessProps): ReactNode {
  const [selected, setSelected] =
    useState<readonly AsyncComboboxOption[]>(initialSelected);
  const [query, setQuery] = useState('');

  return (
    <AsyncCombobox
      id='organization'
      label='Organization'
      hint={hint}
      placeholder='Search organizations'
      multiple={multiple}
      selected={selected}
      options={options}
      query={query}
      onQueryChange={setQuery}
      onSelect={option => {
        setSelected(previous =>
          multiple
            ? [...previous.filter(item => item.id !== option.id), option]
            : [option]
        );
        onSelect?.(option);
      }}
      onRemove={id => {
        setSelected(previous => previous.filter(item => item.id !== id));
        onRemove?.(id);
      }}
      maxResults={maxResults}
      footer={footer}
    />
  );
}

/** Open the popover through its combobox trigger. */
function openList(): void {
  fireEvent.click(screen.getByRole('combobox', { name: 'Organization' }));
}

/**
 * Make `(max-width: 767px)` match so the mobile sheet variant renders, like
 * the shared combobox fixtures do.
 */
function stubMobileViewport(): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('(max-width: 767px)'),
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn()
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AsyncCombobox (mobile sheet)', () => {
  it('opens a drawer sheet with the search input and results', async () => {
    stubMobileViewport();
    render(<Harness options={[ACME, BETA]} />);

    openList();

    expect(
      await screen.findByPlaceholderText('Search organizations')
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('option', { name: /Acme Corp/ })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('option', { name: /Beta Health/ })
    ).toBeInTheDocument();
    expect(document.querySelector('[data-vaul-drawer]')).not.toBeNull();
  });

  it('picks a single option and closes the sheet', async () => {
    stubMobileViewport();
    const onSelect = vi.fn();
    render(<Harness options={[ACME, BETA]} onSelect={onSelect} />);

    openList();
    fireEvent.click(await screen.findByRole('option', { name: /Acme Corp/ }));

    expect(onSelect).toHaveBeenCalledWith(ACME);
    await waitFor(() => {
      expect(
        screen.queryByRole('option', { name: /Beta Health/ })
      ).not.toBeInTheDocument();
    });
    expect(
      screen.getByRole('button', { name: 'Remove Acme Corp' })
    ).toBeInTheDocument();
  });
});

describe('AsyncCombobox (single mode)', () => {
  it('shows the selected label in the trigger instead of a chip', async () => {
    render(<Harness options={[ACME, BETA]} />);

    openList();
    fireEvent.click(await screen.findByRole('option', { name: /Acme Corp/ }));

    await waitFor(() => {
      expect(
        screen.queryByRole('option', { name: /Beta Health/ })
      ).not.toBeInTheDocument();
    });

    const trigger = screen.getByRole('combobox', { name: 'Organization' });
    expect(trigger).toHaveTextContent('Acme Corp');
    expect(document.querySelector('[data-slot="async-combobox-chips"]')).toBe(
      null
    );
  });

  it('calls onRemove with the selected id when the clear button is clicked', async () => {
    const onSelect = vi.fn();
    const onRemove = vi.fn();
    render(
      <Harness options={[ACME, BETA]} onSelect={onSelect} onRemove={onRemove} />
    );

    openList();
    fireEvent.click(await screen.findByRole('option', { name: /Acme Corp/ }));

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(ACME);

    const removeButton = screen.getByRole('button', {
      name: 'Remove Acme Corp'
    });
    fireEvent.click(removeButton);
    expect(onRemove).toHaveBeenCalledWith('acme');
  });

  it('shows the placeholder and no remove button without a selection', () => {
    render(<Harness options={[ACME, BETA]} />);

    const trigger = screen.getByRole('combobox', { name: 'Organization' });
    expect(trigger).toHaveTextContent('Search organizations');
    expect(
      screen.queryByRole('button', { name: /^Remove / })
    ).not.toBeInTheDocument();
  });
});

describe('AsyncCombobox (multi mode)', () => {
  it('keeps the list open, shows every pick as a pill and toggles picks off', async () => {
    const onSelect = vi.fn();
    const onRemove = vi.fn();
    render(
      <Harness
        multiple
        options={[ACME, BETA]}
        onSelect={onSelect}
        onRemove={onRemove}
      />
    );

    const field = screen
      .getByRole('combobox', { name: 'Organization' })
      .closest('[data-slot="async-combobox-field"]') as HTMLElement;

    openList();
    fireEvent.click(await screen.findByRole('option', { name: /Acme Corp/ }));

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Remove Acme Corp' })
      ).toBeInTheDocument();
    });
    expect(
      screen.getByRole('option', { name: /Beta Health/ })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('option', { name: /Beta Health/ }));

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Remove Beta Health' })
      ).toBeInTheDocument();
    });
    expect(onSelect).toHaveBeenCalledTimes(2);

    const pills = screen.getAllByRole('button', { name: /^Remove / });
    expect(pills).toHaveLength(2);
    for (const pill of pills) {
      expect(field.contains(pill)).toBe(false);
    }

    fireEvent.click(screen.getByRole('option', { name: /Acme Corp/ }));

    expect(onRemove).toHaveBeenCalledWith('acme');
    expect(
      screen.getByRole('option', { name: /Beta Health/ })
    ).toBeInTheDocument();
  });
});

describe('AsyncCombobox (field layout)', () => {
  it('renders a visible label tied to the trigger and an optional hint line', () => {
    render(
      <Harness options={[ACME]} hint='The institution that owns the study.' />
    );

    expect(screen.getByLabelText('Organization')).toBe(
      screen.getByRole('combobox', { name: 'Organization' })
    );
    expect(
      screen.getByText('The institution that owns the study.')
    ).toBeInTheDocument();
  });

  it('renders multi-select chips below the field row with muted styling', () => {
    render(
      <Harness multiple options={[ACME, BETA]} initialSelected={[ACME, BETA]} />
    );

    const field = screen
      .getByRole('combobox', { name: 'Organization' })
      .closest('[data-slot="async-combobox-field"]') as HTMLElement;
    const chips = document.querySelector(
      '[data-slot="async-combobox-chips"]'
    ) as HTMLElement;

    expect(field.contains(chips)).toBe(false);

    const removeButtons = within(chips).getAllByRole('button', {
      name: /^Remove /
    });
    expect(removeButtons).toHaveLength(2);

    for (const removeButton of removeButtons) {
      const chip = removeButton.parentElement as HTMLElement;
      expect(chip).toHaveClass('bg-muted');
      expect(chip).toHaveClass('border-border');
      expect(chip).not.toHaveClass('bg-secondary');
    }
  });

  it('keeps the trigger full width in multiple mode with two selected options', () => {
    render(
      <Harness multiple options={[ACME, BETA]} initialSelected={[ACME, BETA]} />
    );

    expect(screen.getByRole('combobox', { name: 'Organization' })).toHaveClass(
      'w-full'
    );
  });
});

describe('AsyncCombobox (trigger a11y wiring)', () => {
  it('reports collapsed without a list reference while the list is closed', () => {
    render(<Harness options={[ACME]} />);

    const trigger = screen.getByRole('combobox', { name: 'Organization' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).not.toHaveAttribute('aria-controls');
  });

  it('references the rendered listbox while the list is open', async () => {
    render(<Harness options={[ACME]} />);

    openList();
    await screen.findByRole('option', { name: /Acme Corp/ });

    const trigger = screen.getByRole('combobox', { name: 'Organization' });
    const listbox = screen.getByRole('listbox');
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(trigger).toHaveAttribute('aria-controls', listbox.id);
    expect(listbox.id).not.toBe('');
  });
});

describe('AsyncCombobox (list composition)', () => {
  it('renders selected options first with a checkmark, then at most maxResults results, then the footer', async () => {
    const results = makeResults(12);
    render(
      <Harness
        options={results}
        initialSelected={[ACME]}
        footer={<button type='button'>+ Add as new organization</button>}
      />
    );

    openList();
    await screen.findByRole('option', { name: /Acme Corp/ });

    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(11);
    expect(options[0]).toHaveTextContent('Acme Corp');
    expect(options[0].querySelector('svg.lucide-check')).not.toBeNull();
    expect(options[1]).toHaveTextContent('Result 1');
    expect(options[10]).toHaveTextContent('Result 10');
    expect(screen.queryByText('Result 11')).not.toBeInTheDocument();
    expect(screen.queryByText('Result 12')).not.toBeInTheDocument();

    for (const result of options.slice(1)) {
      expect(result.querySelector('svg.lucide-check')).toBeNull();
    }

    const footer = screen.getByRole('button', {
      name: '+ Add as new organization'
    });
    expect(
      options[10].compareDocumentPosition(footer) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });
});
