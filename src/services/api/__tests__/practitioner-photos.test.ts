import { QueryClient } from '@tanstack/react-query';
import type { Bundle, Practitioner } from 'fhir/r4';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { directoryKey } from '../directory';
import {
  practitionerPhotosQuery,
  resolvePractitionerPhotos
} from '../practitioner-photos';

const httpGet = vi.fn();

vi.mock('../../api', () => ({
  getAPI: () => Promise.resolve({ get: httpGet })
}));

/** Build a Practitioner with an optional photo url. */
function practitioner(id: string, photoUrl?: string): Practitioner {
  return {
    resourceType: 'Practitioner',
    id,
    photo: photoUrl ? [{ url: photoUrl }] : undefined
  };
}

/** Build a searchset bundle from the given resources. */
function makeBundle(...resources: Practitioner[]): Bundle<Practitioner> {
  return {
    resourceType: 'Bundle',
    type: 'searchset',
    entry: resources.map(resource => ({ resource }))
  };
}

/** Seed one Practitioner into the directory cache written by fetchDirectory. */
function seed(client: QueryClient, resource: Practitioner): void {
  client.setQueryData(
    directoryKey('Practitioner', resource.id as string),
    resource
  );
}

describe('practitioner photos', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    httpGet.mockReset();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } }
    });
  });

  it('returns the photo url of author references already cached in the directory without issuing a request', async () => {
    seed(queryClient, practitioner('p1', 'https://example.com/p1.jpg'));

    const photos = await resolvePractitionerPhotos(queryClient, [
      'Practitioner/p1'
    ]);

    expect(photos['Practitioner/p1']).toBe('https://example.com/p1.jpg');
    expect(httpGet).not.toHaveBeenCalled();
  });

  it('fetches only the references missing from the cache and returns their photo url', async () => {
    seed(queryClient, practitioner('p1', 'https://example.com/p1.jpg'));
    httpGet.mockResolvedValue({
      data: makeBundle(practitioner('p2', 'https://example.com/p2.jpg'))
    });

    const photos = await resolvePractitionerPhotos(queryClient, [
      'Practitioner/p1',
      'Practitioner/p2'
    ]);

    expect(httpGet).toHaveBeenCalledTimes(1);
    const url = String(httpGet.mock.calls[0][0]);
    expect(url).toContain('_id=p2');
    expect(url).not.toContain('p1');
    expect(photos['Practitioner/p1']).toBe('https://example.com/p1.jpg');
    expect(photos['Practitioner/p2']).toBe('https://example.com/p2.jpg');
  });

  it('returns undefined for a reference whose Practitioner carries no photo', async () => {
    httpGet.mockResolvedValue({ data: makeBundle(practitioner('p3')) });

    const photos = await resolvePractitionerPhotos(queryClient, [
      'Practitioner/p3'
    ]);

    expect(httpGet).toHaveBeenCalledTimes(1);
    expect(photos['Practitioner/p3']).toBeUndefined();
  });

  it('exposes the lookup as a query keyed by the reference list', () => {
    const options = practitionerPhotosQuery(queryClient, [
      'Practitioner/p2',
      'Practitioner/p1',
      'Practitioner/p2'
    ]);

    expect(options.queryKey).toEqual([
      'practitioner-photos',
      ['Practitioner/p1', 'Practitioner/p2']
    ]);
  });
});
