import { apiRequest, apiRequestWithStatus } from './api-request';

/** Envelope returned by the generic hook endpoints. */
export interface HookEnvelope<TData> {
  success: boolean;
  message?: string;
  data: TData;
}

/** Poll interval for async hook requests in milliseconds. */
export const HOOK_POLL_INTERVAL_MS = 1000;

/** Total time budget for polling an async hook request in milliseconds. */
export const HOOK_POLL_TIMEOUT_MS = 30_000;

/** Body of an async 202 hook reply carrying the request to poll. */
interface HookRequestPayload {
  requestId?: string;
}

/** Owner-visible view of a polled hook request. */
interface HookRequestView {
  status: string;
  result?: unknown;
}

/** Options for invoking a hook service. */
export interface HookInvokeOptions {
  body?: unknown;
  headers?: Record<string, string>;
}

/** Pause execution for the given number of milliseconds. */
function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/** Convert a JSON string result back to its value, keeping raw strings intact. */
function parseResult(result: unknown): unknown {
  if (typeof result !== 'string') return result;
  try {
    return JSON.parse(result) as unknown;
  } catch {
    return result;
  }
}

/** Poll an owner-only hook request until it completes. */
export async function waitForHookResult<TResult>(
  requestId: string
): Promise<TResult> {
  for (;;) {
    const response = await apiRequest<HookEnvelope<HookRequestView>>(
      'GET',
      `/api/v1/hook/requests/${encodeURIComponent(requestId)}`
    );
    const view = response?.data;
    if (view?.status === 'completed') {
      return parseResult(view.result) as TResult;
    }
    if (view?.status !== 'active') {
      throw new Error(`Unexpected hook request status ${view?.status}`);
    }
    await delay(HOOK_POLL_INTERVAL_MS);
  }
}

/**
 * Invoke one generic hook service and return its provider reply. A 202
 * response is polled until the request completes.
 *
 * @param provider - Hook provider segment.
 * @param service - Hook service listing name.
 * @param options - Optional request body and headers.
 * @returns The provider reply from the 200 response or completed request.
 */
export async function invokeHook<TResult>(
  provider: string,
  service: string,
  options: HookInvokeOptions = {}
): Promise<TResult> {
  const response = await apiRequestWithStatus<HookEnvelope<unknown>>(
    'POST',
    `/api/v1/hook/${encodeURIComponent(provider)}/${encodeURIComponent(service)}`,
    {
      ...(options.body !== undefined && { body: options.body }),
      ...(options.headers !== undefined && { headers: options.headers })
    }
  );
  if (response.status === 202) {
    const payload = response.data?.data as HookRequestPayload | undefined;
    if (!payload?.requestId) {
      throw new Error('Hook async response missing requestId');
    }
    return waitForHookResult<TResult>(payload.requestId);
  }
  return response.data?.data as TResult;
}
