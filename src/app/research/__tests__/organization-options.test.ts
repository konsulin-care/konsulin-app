import { mergeOrganizationOptions } from '@/app/research/organization-options';
import type { OrganizationSearchResult } from '@/services/api/party-search';
import type { RorOrganization } from '@/services/api/ror-search';
import { describe, expect, it } from 'vitest';

const rorStored: RorOrganization = {
  rorId: '05abcde12',
  name: 'Stored University',
  aliases: ['SU'],
  city: 'Jakarta',
  country: 'Indonesia',
  types: ['education']
};

const rorPending: RorOrganization = {
  rorId: '05xyzab34',
  name: 'Pending Institute',
  aliases: ['PI', 'Pending Inst'],
  city: 'Bandung',
  country: 'Indonesia',
  website: 'https://pending.example.org',
  types: ['facility']
};

const local: OrganizationSearchResult[] = [
  { id: 'org-1', name: 'First Local' },
  { id: 'org-2', name: 'Second Local' }
];

describe('mergeOrganizationOptions', () => {
  it('uses the stored organization id for a ROR result and drops the duplicate local row', () => {
    const stored = new Map<string, OrganizationSearchResult>([
      ['05abcde12', { id: 'org-1', name: 'Stored University' }]
    ]);

    const options = mergeOrganizationOptions(
      [{ id: 'org-1', name: 'Stored University' }],
      [rorStored],
      stored
    );

    expect(options).toHaveLength(1);
    expect(options[0]).toMatchObject({
      id: 'org-1',
      name: 'Stored University'
    });
    expect(options[0]?.pending).toBeUndefined();
  });

  it('creates a pending option for a ROR result without a stored match', () => {
    const options = mergeOrganizationOptions([], [rorPending], new Map());

    expect(options).toHaveLength(1);
    expect(options[0]).toEqual({
      id: 'ror:05xyzab34',
      name: 'Pending Institute',
      location: 'Bandung, Indonesia',
      pending: {
        key: 'ror:05xyzab34',
        name: 'Pending Institute',
        rorId: '05xyzab34',
        city: 'Bandung',
        country: 'Indonesia',
        website: 'https://pending.example.org',
        aliases: ['PI', 'Pending Inst']
      }
    });
  });

  it('keeps local order and puts local results before unmatched ROR results', () => {
    const options = mergeOrganizationOptions(local, [rorPending], new Map());

    expect(options.map(option => option.id)).toEqual([
      'org-1',
      'org-2',
      'ror:05xyzab34'
    ]);
  });
});
