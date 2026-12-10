import { afterEach, describe, expect, it, vi } from 'vitest';
import { searchRor } from '../ror-search';

const SAMPLE_ITEM = {
  id: 'https://ror.org/05abcde12',
  status: 'active',
  types: ['education'],
  names: [
    {
      value: 'Universitas Contoh',
      types: ['ror_display', 'label'],
      lang: 'id'
    },
    { value: 'UC', types: ['acronym'], lang: null }
  ],
  locations: [
    {
      geonames_id: 1642911,
      geonames_details: {
        name: 'Jakarta',
        country_code: 'ID',
        country_name: 'Indonesia'
      }
    }
  ],
  links: [{ type: 'website', value: 'https://uc.example.ac.id' }]
};

function mockFetch(payload: unknown, ok = true, status = 200) {
  const fetchMock = vi.fn((input: RequestInfo | URL) =>
    Promise.resolve({
      ok,
      status,
      statusText: ok ? 'OK' : 'Error',
      json: () => Promise.resolve(payload),
      url: String(input)
    } as Response)
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('searchRor', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('requests the ROR v2 organizations endpoint and maps an item to the reduced shape', async () => {
    const fetchMock = mockFetch({
      number_of_results: 1,
      items: [SAMPLE_ITEM]
    });

    const organizations = await searchRor('Universitas Contoh & Co');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://api.ror.org/v2/organizations?query=Universitas%20Contoh%20%26%20Co&filter=status:active'
    );
    expect(organizations).toEqual([
      {
        rorId: '05abcde12',
        name: 'Universitas Contoh',
        aliases: ['UC'],
        city: 'Jakarta',
        country: 'Indonesia',
        website: 'https://uc.example.ac.id',
        types: ['education']
      }
    ]);
  });

  it('returns an empty list without any request when the trimmed query is shorter than three characters', async () => {
    const fetchMock = mockFetch({ items: [SAMPLE_ITEM] });

    await expect(searchRor('  ab  ')).resolves.toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('throws on a non-OK response', async () => {
    mockFetch({}, false, 500);

    await expect(searchRor('Universitas')).rejects.toThrow(/500/);
  });
});
