import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchFhirResource } from '../fhir-read';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('@/services/api', () => ({
  getAPI: vi.fn(async () => ({ get }))
}));

describe('fetchFhirResource', () => {
  beforeEach(() => {
    get.mockReset();
  });

  it('GETs the path with params and signal and resolves response data', async () => {
    const data = { resourceType: 'Patient', id: 'p1' };
    const signal = new AbortController().signal;
    get.mockResolvedValueOnce({ data });

    const result = await fetchFhirResource('/fhir/Patient/p1', {
      params: { _summary: 'true' },
      signal
    });

    expect(get).toHaveBeenCalledWith('/fhir/Patient/p1', {
      params: { _summary: 'true' },
      signal
    });
    expect(result).toEqual(data);
  });
});
