import { postStudyTransaction } from '@/app/research/organization-transaction';
import type { ResolvedPendingOrganizations } from '@/app/research/resolve-pending-organizations';
import type { StudyPartiesFormValues } from '@/app/research/study-parties-schema';
import type { AxiosInstance } from 'axios';
import type { Bundle, BundleEntry } from 'fhir/r4';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const resolvePendingOrganizations =
  vi.fn<
    (
      api: AxiosInstance,
      values: StudyPartiesFormValues
    ) => Promise<ResolvedPendingOrganizations>
  >();

vi.mock('@/app/research/resolve-pending-organizations', () => ({
  resolvePendingOrganizations: (
    api: AxiosInstance,
    values: StudyPartiesFormValues
  ): Promise<ResolvedPendingOrganizations> =>
    resolvePendingOrganizations(api, values)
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

const organizationEntry: BundleEntry = {
  fullUrl: 'urn:uuid:org-temp',
  resource: { resourceType: 'Organization', name: 'Pending Institute' },
  request: { method: 'POST', url: 'Organization' }
};

/*
 * Build the non-organization entries from the resolved values so the test can
 * prove the bundle uses the resolved party values, not the raw form values.
 */
function buildEntries(resolved: StudyPartiesFormValues): BundleEntry[] {
  return [
    {
      fullUrl: 'urn:uuid:study-temp',
      resource: {
        resourceType: 'ResearchStudy',
        status: 'active',
        sponsor: { reference: resolved.sponsorOrganizationId }
      },
      request: { method: 'POST', url: 'ResearchStudy' }
    }
  ];
}

function resolvedWith(
  sponsorOrganizationId: string,
  entries: BundleEntry[]
): ResolvedPendingOrganizations {
  return {
    entries,
    values: {
      ...parties,
      sponsorOrganizationId,
      newOrganizations: []
    }
  };
}

function conflictError(status?: number): unknown {
  return {
    response: {
      ...(status === undefined ? {} : { status }),
      data: {
        resourceType: 'OperationOutcome',
        issue: [{ severity: 'error', code: 'conflict' }]
      }
    }
  };
}

/**
 * Read the entries of the bundle passed to the nth POST call.
 *
 * @param call - The recorded API.post call index.
 * @returns The transaction bundle entries.
 */
function postedEntries(call: number): BundleEntry[] {
  const bundle = post.mock.calls[call][1] as Bundle;
  return bundle.entry ?? [];
}

describe('postStudyTransaction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    post.mockResolvedValue({ data: {} });
  });

  it('posts one transaction bundle with organization entries first and the entries built from resolved values after them', async () => {
    resolvePendingOrganizations.mockResolvedValue(
      resolvedWith('org-1', [organizationEntry])
    );

    await postStudyTransaction(API, parties, buildEntries);

    expect(resolvePendingOrganizations).toHaveBeenCalledTimes(1);
    expect(resolvePendingOrganizations).toHaveBeenCalledWith(API, parties);
    expect(post).toHaveBeenCalledTimes(1);

    const [path, bundle] = post.mock.calls[0];
    expect(path).toBe('/fhir');
    expect(bundle).toMatchObject({
      resourceType: 'Bundle',
      type: 'transaction'
    });

    const entries = postedEntries(0);
    expect(entries).toHaveLength(2);
    expect(entries[0]).toEqual(organizationEntry);
    expect(entries[1].resource).toMatchObject({
      resourceType: 'ResearchStudy',
      sponsor: { reference: 'org-1' }
    });
  });

  it('re-resolves the pending organizations and retries once after a conflict', async () => {
    resolvePendingOrganizations
      .mockResolvedValueOnce(
        resolvedWith('urn:uuid:org-temp', [organizationEntry])
      )
      .mockResolvedValueOnce(resolvedWith('org-1', []));
    post
      .mockRejectedValueOnce(conflictError(409))
      .mockResolvedValueOnce({ data: {} });

    await postStudyTransaction(API, parties, buildEntries);

    expect(resolvePendingOrganizations).toHaveBeenCalledTimes(2);
    expect(post).toHaveBeenCalledTimes(2);

    expect(postedEntries(0)[0]).toEqual(organizationEntry);
    const retried = postedEntries(1);
    expect(retried).toHaveLength(1);
    expect(retried[0].resource).toMatchObject({
      resourceType: 'ResearchStudy',
      sponsor: { reference: 'org-1' }
    });
  });

  it('also treats an OperationOutcome conflict issue as a conflict and retries', async () => {
    resolvePendingOrganizations
      .mockResolvedValueOnce(
        resolvedWith('urn:uuid:org-temp', [organizationEntry])
      )
      .mockResolvedValueOnce(resolvedWith('org-1', []));
    post
      .mockRejectedValueOnce(conflictError())
      .mockResolvedValueOnce({ data: {} });

    await postStudyTransaction(API, parties, buildEntries);

    expect(resolvePendingOrganizations).toHaveBeenCalledTimes(2);
    expect(post).toHaveBeenCalledTimes(2);
  });

  it('rethrows when the retry also fails', async () => {
    const retryError = conflictError(409);
    resolvePendingOrganizations
      .mockResolvedValueOnce(
        resolvedWith('urn:uuid:org-temp', [organizationEntry])
      )
      .mockResolvedValueOnce(resolvedWith('org-1', []));
    post
      .mockRejectedValueOnce(conflictError(409))
      .mockRejectedValueOnce(retryError);

    await expect(postStudyTransaction(API, parties, buildEntries)).rejects.toBe(
      retryError
    );

    expect(resolvePendingOrganizations).toHaveBeenCalledTimes(2);
    expect(post).toHaveBeenCalledTimes(2);
  });

  it('does not retry a non-conflict failure', async () => {
    const failure = { response: { status: 500 } };
    resolvePendingOrganizations.mockResolvedValue(
      resolvedWith('org-1', [organizationEntry])
    );
    post.mockRejectedValueOnce(failure);

    await expect(postStudyTransaction(API, parties, buildEntries)).rejects.toBe(
      failure
    );

    expect(resolvePendingOrganizations).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledTimes(1);
  });
});
