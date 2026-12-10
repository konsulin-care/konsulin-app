// @vitest-environment jsdom
import type { AxiosInstance } from 'axios';
import type { Bundle } from 'fhir/r4';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fetchCountBatch,
  type CountRequest,
  type CountTotal
} from '../research-count-batch';

vi.mock('@/services/api', async () => {
  const actual =
    await vi.importActual<Record<string, unknown>>('@/services/api');
  return {
    ...actual,
    getAPI: vi.fn()
  };
});

import { getAPI } from '@/services/api';

const mockAxios = {
  get: vi.fn(),
  post: vi.fn()
} as unknown as AxiosInstance;

const requests: CountRequest[] = [
  {
    key: 'responses',
    url: '/fhir/QuestionnaireResponse?_tag=study-a&status=completed&_summary=count'
  },
  {
    key: 'completions',
    url: '/fhir/QuestionnaireResponse?_tag=study-a&status=completed&_summary=count&_tag=complete'
  },
  {
    key: 'participants',
    url: '/fhir/QuestionnaireResponse?_tag=study-a&status=completed&_summary=count&_tag=joined'
  }
];

/** Build a batch-response bundle with one entry per given status/total pair. */
function makeResponseBundle(
  entries: { status: string; total?: number }[]
): Bundle {
  return {
    resourceType: 'Bundle',
    type: 'batch-response',
    entry: entries.map(entry => ({
      response: { status: entry.status },
      ...(entry.total === undefined
        ? {}
        : {
            resource: {
              resourceType: 'Bundle' as const,
              type: 'searchset' as const,
              total: entry.total
            }
          })
    }))
  };
}

describe('fetchCountBatch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAPI).mockResolvedValue(mockAxios);
  });

  it('posts a single batch bundle whose entries match the query URLs', async () => {
    vi.mocked(mockAxios.post).mockResolvedValue({
      data: makeResponseBundle([
        { status: '200', total: 7 },
        { status: '200', total: 3 },
        { status: '200', total: 11 }
      ])
    });

    await fetchCountBatch(requests);

    expect(mockAxios.post).toHaveBeenCalledTimes(1);
    const [path, bundle] = vi.mocked(mockAxios.post).mock.calls[0] as [
      string,
      Bundle
    ];
    expect(path).toBe('/fhir');
    expect(bundle).toMatchObject({ resourceType: 'Bundle', type: 'batch' });
    expect(bundle.entry).toHaveLength(requests.length);
    expect(bundle.entry?.map(entry => entry.request?.url)).toEqual(
      requests.map(request => request.url)
    );
    expect(bundle.entry?.every(entry => entry.request?.method === 'GET')).toBe(
      true
    );
  });

  it('returns per-entry totals in request order, zero when nothing matched', async () => {
    vi.mocked(mockAxios.post).mockResolvedValue({
      data: makeResponseBundle([
        { status: '200', total: 7 },
        { status: '200' },
        { status: '200', total: 0 }
      ])
    });

    const totals = await fetchCountBatch(requests);

    expect(totals).toEqual<CountTotal[]>([
      { key: 'responses', total: 7 },
      { key: 'completions', total: 0 },
      { key: 'participants', total: 0 }
    ]);
  });

  it('marks an entry as absent when its response status is not 200', async () => {
    vi.mocked(mockAxios.post).mockResolvedValue({
      data: makeResponseBundle([
        { status: '200', total: 7 },
        { status: '500' },
        { status: '404' }
      ])
    });

    const totals = await fetchCountBatch(requests);

    expect(totals).toEqual<CountTotal[]>([
      { key: 'responses', total: 7 },
      { key: 'completions', total: null },
      { key: 'participants', total: null }
    ]);
  });

  it('rejects when the response entry count differs from the request', async () => {
    vi.mocked(mockAxios.post).mockResolvedValue({
      data: makeResponseBundle([
        { status: '200', total: 7 },
        { status: '200', total: 3 }
      ])
    });

    await expect(fetchCountBatch(requests)).rejects.toThrow(
      /entry count mismatch/i
    );
  });

  it('rejects when the response carries no entries at all', async () => {
    vi.mocked(mockAxios.post).mockResolvedValue({
      data: { resourceType: 'Bundle', type: 'batch-response' }
    });

    await expect(fetchCountBatch(requests)).rejects.toThrow(
      /entry count mismatch/i
    );
  });
});
