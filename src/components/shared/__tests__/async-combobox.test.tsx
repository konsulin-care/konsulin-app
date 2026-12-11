import {
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react';
import { type ReactNode, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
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

describe('AsyncCombobox (single mode)', () => {
  it('picks a result, closes the list and renders a removable pill', async () => {
    const onSelect = vi.fn();
    const onRemove = vi.fn();
    render(
      <Harness options={[ACME, BETA]} onSelect={onSelect} onRemove={onRemove} />
    );

    openList();
    const option = await screen.findByRole('option', { name: /Acme Corp/ });
    fireEvent.click(option);

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(ACME);

    await waitFor(() => {
      expect(
        screen.queryByRole('option', { name: /Beta Health/ })
      ).not.toBeInTheDocument();
    });

    const removeButton = screen.getByRole('button', {
      name: 'Remove Acme Corp'
    });
    expect(removeButton).toBeInTheDocument();

    fireEvent.click(removeButton);
    expect(onRemove).toHaveBeenCalledWith('acme');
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

    const field = screen.getByRole('combobox', {
      name: 'Organization'
    }).parentElement as HTMLElement;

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

    const pills = within(field).getAllByRole('button', {
      name: /^Remove /
    });
    expect(pills).toHaveLength(2);

    fireEvent.click(screen.getByRole('option', { name: /Acme Corp/ }));

    expect(onRemove).toHaveBeenCalledWith('acme');
    expect(
      screen.getByRole('option', { name: /Beta Health/ })
    ).toBeInTheDocument();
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
