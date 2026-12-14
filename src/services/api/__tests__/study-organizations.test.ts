import type { ApiClient } from '@/services/api';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createStudyOrganizations } from '../study-organizations';

const mockAxios = { post: vi.fn() };
const API = mockAxios as unknown as ApiClient;

describe('createStudyOrganizations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('posts the batch to the organizations endpoint and maps each key to its id', async () => {
    mockAxios.post.mockResolvedValue({
      data: { resolved: { 'ror:0116zj450': 'ror-0116zj450', 'new:a': 'org-9' } }
    });

    const resolved = await createStudyOrganizations(
      [
        {
          key: 'ror:0116zj450',
          rorId: '0116zj450',
          name: 'University of Indonesia',
          aliases: ['UI'],
          city: 'Depok',
          country: 'Indonesia',
          website: 'https://www.ui.ac.id/'
        },
        { key: 'new:a', name: 'Klinik Baru' }
      ],
      API
    );

    expect(mockAxios.post).toHaveBeenCalledTimes(1);
    const [path, body] = mockAxios.post.mock.calls[0] as [string, unknown];
    expect(path).toBe('/api/v1/research/organizations');
    expect(body).toEqual({
      organizations: [
        {
          key: 'ror:0116zj450',
          rorId: '0116zj450',
          name: 'University of Indonesia',
          aliases: ['UI'],
          city: 'Depok',
          country: 'Indonesia',
          website: 'https://www.ui.ac.id/'
        },
        { key: 'new:a', name: 'Klinik Baru' }
      ]
    });
    expect(resolved).toEqual(
      new Map([
        ['ror:0116zj450', 'ror-0116zj450'],
        ['new:a', 'org-9']
      ])
    );
  });

  it('returns an empty map without a request for an empty batch', async () => {
    const resolved = await createStudyOrganizations([], API);

    expect(resolved.size).toBe(0);
    expect(mockAxios.post).not.toHaveBeenCalled();
  });

  it('omits undefined optional fields from each posted entry', async () => {
    mockAxios.post.mockResolvedValue({
      data: { resolved: { 'new:a': 'org-1' } }
    });

    await createStudyOrganizations(
      [
        {
          key: 'new:a',
          name: 'Klinik Baru',
          rorId: undefined,
          aliases: undefined,
          city: undefined,
          country: 'Indonesia',
          website: undefined
        }
      ],
      API
    );

    const [, body] = mockAxios.post.mock.calls[0] as [
      string,
      { organizations: Record<string, unknown>[] }
    ];
    expect(Object.keys(body.organizations[0]).toSorted()).toEqual([
      'country',
      'key',
      'name'
    ]);
  });

  it('ignores keys it did not request and tolerates a missing resolved field', async () => {
    mockAxios.post.mockResolvedValueOnce({
      data: { resolved: { 'new:a': 'org-1', 'new:other': 'org-2' } }
    });
    const mapped = await createStudyOrganizations(
      [{ key: 'new:a', name: 'A' }],
      API
    );
    expect([...mapped.keys()]).toEqual(['new:a']);

    mockAxios.post.mockResolvedValueOnce({ data: {} });
    const empty = await createStudyOrganizations(
      [{ key: 'new:a', name: 'A' }],
      API
    );
    expect(empty.size).toBe(0);
  });
});
