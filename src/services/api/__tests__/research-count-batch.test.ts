// @vitest-environment jsdom
import type { AxiosInstance } from 'axios';
import type { Bundle, BundleEntry, FhirResource } from 'fhir/r4';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CountBatchError,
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
  entries: { status: string; total?: number; diagnostics?: string }[]
): Bundle {
  const bundleEntries: BundleEntry<FhirResource>[] = entries.map(entry => {
    let resource: FhirResource | undefined;
    if (entry.diagnostics !== undefined) {
      resource = {
        resourceType: 'OperationOutcome',
        issue: [
          {
            severity: 'error',
            code: 'processing',
            diagnostics: entry.diagnostics
          }
        ]
      };
    } else if (entry.total !== undefined) {
      resource = {
        resourceType: 'Bundle',
        type: 'searchset',
        total: entry.total
      };
    }
    return {
      response: { status: entry.status },
      ...(resource === undefined ? {} : { resource })
    };
  });
  return {
    resourceType: 'Bundle',
    type: 'batch-response',
    entry: bundleEntries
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
      requests.map(request => request.url.replace(/^\/fhir/, ''))
    );
    expect(bundle.entry?.every(entry => entry.request?.method === 'GET')).toBe(
      true
    );
  });

  it('normalises entry URLs to one leading slash without the /fhir prefix', async () => {
    vi.mocked(mockAxios.post).mockResolvedValue({
      data: makeResponseBundle([
        { status: '200', total: 1 },
        { status: '200', total: 2 },
        { status: '200', total: 3 },
        { status: '200', total: 4 }
      ])
    });

    await fetchCountBatch([
      { key: 'a', url: '/fhir/QuestionnaireResponse?_summary=count' },
      { key: 'b', url: 'fhir/QuestionnaireResponse?_summary=count' },
      { key: 'c', url: '/QuestionnaireResponse?_summary=count' },
      { key: 'd', url: 'QuestionnaireResponse?_summary=count' }
    ]);

    const [, bundle] = vi.mocked(mockAxios.post).mock.calls[0] as [
      string,
      Bundle
    ];
    expect(bundle.entry?.map(entry => entry.request?.url)).toEqual([
      '/QuestionnaireResponse?_summary=count',
      '/QuestionnaireResponse?_summary=count',
      '/QuestionnaireResponse?_summary=count',
      '/QuestionnaireResponse?_summary=count'
    ]);
  });

  it('forwards the requested limiter priority to the bundle POST', async () => {
    vi.mocked(mockAxios.post).mockResolvedValue({
      data: makeResponseBundle([
        { status: '200', total: 7 },
        { status: '200', total: 3 },
        { status: '200', total: 11 }
      ])
    });

    await fetchCountBatch(requests, 'background');

    const [path, , config] = vi.mocked(mockAxios.post).mock.calls[0] as [
      string,
      Bundle,
      { priority?: string }
    ];
    expect(path).toBe('/fhir');
    expect(config).toMatchObject({ priority: 'background' });
  });

  it('returns per-entry totals in request order, including explicit zero', async () => {
    vi.mocked(mockAxios.post).mockResolvedValue({
      data: makeResponseBundle([
        { status: '200', total: 7 },
        { status: '200', total: 0 },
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

  it('throws a retryable CountBatchError for 429 and 5xx entries', async () => {
    vi.mocked(mockAxios.post).mockResolvedValue({
      data: makeResponseBundle([
        { status: '200', total: 7 },
        { status: '429', diagnostics: 'too many requests' },
        { status: '503', diagnostics: 'service unavailable' }
      ])
    });

    let error: unknown;
    try {
      await fetchCountBatch(requests);
    } catch (caught) {
      error = caught;
    }

    expect(error).toBeInstanceOf(CountBatchError);
    const batchError = error as CountBatchError;
    expect(batchError.retryable).toBe(true);
    expect(batchError.failures).toEqual([
      { index: 1, status: '429', diagnostics: 'too many requests' },
      { index: 2, status: '503', diagnostics: 'service unavailable' }
    ]);
  });

  it('throws a retryable CountBatchError when a 200 entry has no finite total', async () => {
    vi.mocked(mockAxios.post).mockResolvedValue({
      data: makeResponseBundle([
        { status: '200', total: 7 },
        { status: '200' },
        { status: '200', total: 11 }
      ])
    });

    let error: unknown;
    try {
      await fetchCountBatch(requests);
    } catch (caught) {
      error = caught;
    }

    expect(error).toBeInstanceOf(CountBatchError);
    const batchError = error as CountBatchError;
    expect(batchError.retryable).toBe(true);
    expect(batchError.failures).toHaveLength(1);
    expect(batchError.failures[0]).toMatchObject({
      index: 1,
      status: '200'
    });
  });

  it('throws a non-retryable CountBatchError for another non-200 status', async () => {
    vi.mocked(mockAxios.post).mockResolvedValue({
      data: makeResponseBundle([
        { status: '200', total: 7 },
        { status: '404', diagnostics: 'not found' },
        { status: '200', total: 11 }
      ])
    });

    let error: unknown;
    try {
      await fetchCountBatch(requests);
    } catch (caught) {
      error = caught;
    }

    expect(error).toBeInstanceOf(CountBatchError);
    const batchError = error as CountBatchError;
    expect(batchError.retryable).toBe(false);
    expect(batchError.failures).toEqual([
      { index: 1, status: '404', diagnostics: 'not found' }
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
