import { QueryClient } from '@tanstack/react-query';
import type { AxiosInstance } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DIRECTORY_STALE_TIME,
  directoryKey,
  fetchDirectory
} from '../directory';

/** Build an axios-like fake whose get resolves from a handler. */
function makeAPI(handler: (url: string) => unknown): AxiosInstance {
  return {
    get: vi.fn(async (url: string) => ({ data: handler(url) }))
  } as unknown as AxiosInstance;
}

/** Build a searchset bundle from the given resources. */
function makeBundle(...resources: unknown[]) {
  return {
    resourceType: 'Bundle',
    type: 'searchset',
    entry: resources.map(resource => ({ resource }))
  };
}

describe('directoryKey', () => {
  it('keys a resource by type and id', () => {
    expect(directoryKey('Practitioner', 'p1')).toEqual([
      'directory',
      'Practitioner',
      'p1'
    ]);
  });

  it('uses a one hour stale time', () => {
    expect(DIRECTORY_STALE_TIME).toBe(60 * 60_000);
  });
});

describe('fetchDirectory', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient();
  });

  it('fetches PractitionerRole and Organization ids in chunks of 50', async () => {
    const roles = Array.from(
      { length: 120 },
      (_, i) => `PractitionerRole/r${i}`
    );
    const orgs = Array.from({ length: 60 }, (_, i) => `Organization/o${i}`);
    const API = makeAPI(() => makeBundle());

    await fetchDirectory(queryClient, [...roles, ...orgs], API);

    const urls = vi.mocked(API.get).mock.calls.map(call => String(call[0]));
    const roleUrls = urls.filter(url =>
      url.startsWith('/fhir/PractitionerRole?')
    );
    const orgUrls = urls.filter(url => url.startsWith('/fhir/Organization?'));

    expect(roleUrls).toHaveLength(3);
    expect(orgUrls).toHaveLength(2);
    expect(roleUrls[0]).toContain(
      '_include=PractitionerRole:practitioner&_include=PractitionerRole:organization'
    );
    expect(roleUrls[0]).toContain('_count=100');
    expect(roleUrls[0]).toContain('r0,r1');
    expect(orgUrls[0]).toContain('_id=o0,o1');
  });

  it('seeds returned resources including included ones', async () => {
    const API = makeAPI(() =>
      makeBundle(
        { resourceType: 'PractitionerRole', id: 'r1' },
        { resourceType: 'Practitioner', id: 'p1', name: [{ family: 'Doe' }] },
        { resourceType: 'Organization', id: 'o1', name: 'Clinic' }
      )
    );

    const result = await fetchDirectory(
      queryClient,
      ['PractitionerRole/r1', 'Organization/o1'],
      API
    );

    expect(result.get('PractitionerRole/r1')).toEqual({
      resourceType: 'PractitionerRole',
      id: 'r1'
    });
    expect(result.get('Practitioner/p1')).toMatchObject({ id: 'p1' });
    expect(result.get('Organization/o1')).toMatchObject({ id: 'o1' });
    expect(
      queryClient.getQueryData(directoryKey('Practitioner', 'p1'))
    ).toEqual({
      resourceType: 'Practitioner',
      id: 'p1',
      name: [{ family: 'Doe' }]
    });
    expect(
      queryClient.getQueryData(directoryKey('Organization', 'o1'))
    ).toEqual({ resourceType: 'Organization', id: 'o1', name: 'Clinic' });
  });

  it('serves fresh entries from cache without requesting them', async () => {
    queryClient.setQueryData(directoryKey('PractitionerRole', 'cached'), {
      resourceType: 'PractitionerRole',
      id: 'cached'
    });
    const API = makeAPI(() => makeBundle());

    const result = await fetchDirectory(
      queryClient,
      ['PractitionerRole/cached'],
      API
    );

    expect(API.get).not.toHaveBeenCalled();
    expect(result.get('PractitionerRole/cached')).toMatchObject({
      id: 'cached'
    });
    expect(
      Date.now() -
        (queryClient.getQueryState(directoryKey('PractitionerRole', 'cached'))
          ?.dataUpdatedAt ?? 0)
    ).toBeLessThan(DIRECTORY_STALE_TIME);
  });

  it('returns the referenced Practitioner of a cached PractitionerRole', async () => {
    queryClient.setQueryData(directoryKey('PractitionerRole', 'role-1'), {
      resourceType: 'PractitionerRole',
      id: 'role-1',
      practitioner: { reference: 'Practitioner/p1' }
    });
    queryClient.setQueryData(directoryKey('Practitioner', 'p1'), {
      resourceType: 'Practitioner',
      id: 'p1',
      name: [{ family: 'Doe' }]
    });
    const API = makeAPI(() => makeBundle());

    const result = await fetchDirectory(
      queryClient,
      ['PractitionerRole/role-1'],
      API
    );

    expect(API.get).not.toHaveBeenCalled();
    expect(result.get('Practitioner/p1')).toMatchObject({ id: 'p1' });
  });

  it('requests the Practitioner of a cached PractitionerRole when not cached', async () => {
    queryClient.setQueryData(directoryKey('PractitionerRole', 'role-1'), {
      resourceType: 'PractitionerRole',
      id: 'role-1',
      practitioner: { reference: 'Practitioner/p1' }
    });
    const API = makeAPI(url =>
      url.startsWith('/fhir/Practitioner?')
        ? makeBundle({ resourceType: 'Practitioner', id: 'p1' })
        : makeBundle()
    );

    const result = await fetchDirectory(
      queryClient,
      ['PractitionerRole/role-1'],
      API
    );

    expect(
      vi.mocked(API.get).mock.calls.map(call => String(call[0]))
    ).toContain('/fhir/Practitioner?_id=p1&_count=100');
    expect(result.get('Practitioner/p1')).toMatchObject({ id: 'p1' });
  });
});
