import { postStudyTransaction } from '@/app/research/organization-transaction';
import type { ResolvedPendingOrganizations } from '@/app/research/resolve-pending-organizations';
import type { StudyPartiesFormValues } from '@/app/research/study-parties-schema';
import type { ApiClient } from '@/services/api';
import type { AxiosInstance } from 'axios';
import type { Bundle, BundleEntry } from 'fhir/r4';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const resolvePendingOrganizations =
  vi.fn<
    (
      values: StudyPartiesFormValues,
      client?: ApiClient
    ) => Promise<ResolvedPendingOrganizations>
  >();

vi.mock('@/app/research/resolve-pending-organizations', () => ({
  resolvePendingOrganizations: (
    values: StudyPartiesFormValues,
    client?: ApiClient
  ): Promise<ResolvedPendingOrganizations> =>
    resolvePendingOrganizations(values, client)
}));

const post = vi.fn();
const API = { post } as unknown as AxiosInstance;

const parties: StudyPartiesFormValues = {
  principalInvestigatorRoleId: 'role-1',
  contactEmail: '',
  sponsorOrganizationId: 'ror:05xyzab34',
  collaboratorRoleIds: [],
  collaboratorOrganizationIds: [],
  newOrganizations: [
    { key: 'ror:05xyzab34', name: 'Pending Institute', rorId: '05xyzab34' }
  ]
};

/*
 * Build the entries from the resolved values so the test can prove the bundle
 * uses the resolved party values, not the raw form values.
 */
function buildEntries(resolved: StudyPartiesFormValues): BundleEntry[] {
  return [
    {
      fullUrl: 'urn:uuid:study-temp',
      resource: {
        resourceType: 'ResearchStudy',
        status: 'active',
        sponsor: { reference: `Organization/${resolved.sponsorOrganizationId}` }
      },
      request: { method: 'POST', url: 'ResearchStudy' }
    }
  ];
}

function resolvedWith(
  sponsorOrganizationId: string
): ResolvedPendingOrganizations {
  return {
    values: { ...parties, sponsorOrganizationId, newOrganizations: [] }
  };
}

describe('postStudyTransaction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    post.mockResolvedValue({ data: {} });
    resolvePendingOrganizations.mockResolvedValue(resolvedWith('org-1'));
  });

  it('posts one transaction bundle whose entries are exactly the entries built from the resolved values', async () => {
    await postStudyTransaction(API, parties, buildEntries);

    expect(resolvePendingOrganizations).toHaveBeenCalledTimes(1);
    expect(resolvePendingOrganizations).toHaveBeenCalledWith(parties, API);
    expect(post).toHaveBeenCalledTimes(1);

    const [path, bundle] = post.mock.calls[0] as [string, Bundle];
    expect(path).toBe('/fhir');
    expect(bundle).toMatchObject({
      resourceType: 'Bundle',
      type: 'transaction'
    });
    expect(bundle.entry).toEqual(buildEntries(resolvedWith('org-1').values));
    expect(bundle.entry?.[0].resource).toMatchObject({
      sponsor: { reference: 'Organization/org-1' }
    });
  });

  it('propagates a conflict failure after a single post without retrying', async () => {
    const conflict = {
      response: {
        status: 409,
        data: {
          resourceType: 'OperationOutcome',
          issue: [{ severity: 'error', code: 'conflict' }]
        }
      }
    };
    post.mockRejectedValueOnce(conflict);

    await expect(postStudyTransaction(API, parties, buildEntries)).rejects.toBe(
      conflict
    );

    expect(resolvePendingOrganizations).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledTimes(1);
  });
});
