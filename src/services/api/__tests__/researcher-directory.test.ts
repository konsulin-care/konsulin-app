import type { ApiClient } from '@/services/api';
import { describe, expect, it, vi } from 'vitest';
import {
  lookupResearcherByEmail,
  registerResearcher
} from '../researcher-directory';

function makeAPI() {
  return {
    get: vi.fn(),
    post: vi.fn()
  } as unknown as ApiClient & {
    get: ReturnType<typeof vi.fn>;
    post: ReturnType<typeof vi.fn>;
  };
}

describe('lookupResearcherByEmail', () => {
  it('requests the endpoint with the trimmed lowercase encoded email and maps the result', async () => {
    const API = makeAPI();
    API.get.mockResolvedValue({
      data: {
        status: 'researcher',
        practitionerId: 'Practitioner/1',
        name: 'Ada Lovelace',
        affiliations: [
          {
            practitionerRoleId: 'PractitionerRole/1',
            organizationId: 'Organization/1',
            organizationName: 'Universitas Contoh'
          }
        ]
      }
    });

    const result = await lookupResearcherByEmail('  Ada@Example.COM ', API);

    expect(API.get).toHaveBeenCalledTimes(1);
    expect(API.get).toHaveBeenCalledWith(
      '/api/v1/research/researchers?email=ada%40example.com'
    );
    expect(result).toEqual({
      status: 'researcher',
      practitionerId: 'Practitioner/1',
      name: 'Ada Lovelace',
      affiliations: [
        {
          practitionerRoleId: 'PractitionerRole/1',
          organizationId: 'Organization/1',
          organizationName: 'Universitas Contoh'
        }
      ]
    });
  });

  it('normalizes a missing affiliations field to an empty list', async () => {
    const API = makeAPI();
    API.get.mockResolvedValue({
      data: { status: 'not_researcher', practitionerId: 'Practitioner/2' }
    });

    await expect(lookupResearcherByEmail('x@y.org', API)).resolves.toEqual({
      status: 'not_researcher',
      practitionerId: 'Practitioner/2',
      affiliations: []
    });
  });

  it('returns not_found without a request for an implausible email', async () => {
    const API = makeAPI();

    await expect(
      lookupResearcherByEmail('  not-an-email ', API)
    ).resolves.toEqual({ status: 'not_found', affiliations: [] });
    await expect(lookupResearcherByEmail('user@nodot', API)).resolves.toEqual({
      status: 'not_found',
      affiliations: []
    });
    expect(API.get).not.toHaveBeenCalled();
  });
});

describe('registerResearcher', () => {
  it('posts the trimmed lowercase email, organizations and omits a blank name', async () => {
    const API = makeAPI();
    API.post.mockResolvedValue({
      data: {
        practitionerId: 'Practitioner/3',
        name: 'Ada Lovelace',
        created: true,
        invited: true,
        affiliations: [
          {
            practitionerRoleId: 'PractitionerRole/3',
            organizationId: 'Organization/3',
            organizationName: 'Universitas Contoh'
          }
        ]
      }
    });

    const result = await registerResearcher(
      {
        email: '  Ada@Example.COM ',
        name: '   ',
        organizations: [
          { id: 'Organization/1' },
          {
            rorId: '05abcde12',
            name: 'Universitas Contoh',
            country: 'Indonesia'
          }
        ]
      },
      API
    );

    expect(API.post).toHaveBeenCalledTimes(1);
    expect(API.post).toHaveBeenCalledWith('/api/v1/research/researchers', {
      email: 'ada@example.com',
      organizations: [
        { id: 'Organization/1' },
        { rorId: '05abcde12', name: 'Universitas Contoh', country: 'Indonesia' }
      ]
    });
    expect(result).toEqual({
      practitionerId: 'Practitioner/3',
      name: 'Ada Lovelace',
      created: true,
      invited: true,
      affiliations: [
        {
          practitionerRoleId: 'PractitionerRole/3',
          organizationId: 'Organization/3',
          organizationName: 'Universitas Contoh'
        }
      ]
    });
  });
});
