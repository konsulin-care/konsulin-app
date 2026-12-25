import type { RequestPriority } from '@/lib/request-limiter';
import { getAPI, type ApiClient } from './api';

/** Supported HTTP methods for data requests. */
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** Options accepted by {@link apiRequest}. */
export interface ApiRequestOptions {
  body?: unknown;
  params?: Record<string, unknown>;
  headers?: Record<string, string>;
  priority?: RequestPriority;
  signal?: AbortSignal;
  client?: ApiClient;
}

/** Request config type derived from the client's method signature. */
type RequestConfig = NonNullable<Parameters<ApiClient['get']>[1]>;

/** Response shape carrying the status and data resolved by an HTTP call. */
interface DataResponse<TResponse> {
  status: number;
  data: TResponse;
}

/** Result of a request that exposes both HTTP status and parsed body. */
export interface ApiResponse<TResponse> {
  status: number;
  data: TResponse;
}

/**
 * Builds the positional arguments for a body-bearing verb, omitting trailing
 * undefined arguments while keeping an explicit `null` body.
 *
 * @param body - Request body, if any.
 * @param config - Request config, possibly empty.
 * @param hasConfig - Whether the config contains any defined key.
 * @returns The arguments to pass after the path.
 */
function bodyArgs(
  body: unknown,
  config: RequestConfig,
  hasConfig: boolean
): [unknown?, RequestConfig?] {
  if (hasConfig) return [body, config];
  if (body !== undefined) return [body];
  return [];
}

/**
 * Dispatches a GET or DELETE call through the client's method shorthand.
 *
 * @param client - Axios instance to use.
 * @param method - HTTP verb, GET or DELETE.
 * @param path - Request path.
 * @param config - Request config.
 * @param hasConfig - Whether the config contains any defined key.
 * @returns A promise resolving to the response data wrapper.
 */
function requestWithoutBody<TResponse>(
  client: ApiClient,
  method: 'GET' | 'DELETE',
  path: string,
  config: RequestConfig,
  hasConfig: boolean
): Promise<DataResponse<TResponse>> {
  if (method === 'GET') {
    return hasConfig
      ? client.get<TResponse>(path, config)
      : client.get<TResponse>(path);
  }
  return hasConfig
    ? client.delete<TResponse>(path, config)
    : client.delete<TResponse>(path);
}

/**
 * Dispatches a POST, PUT or PATCH call through the client's method shorthand.
 *
 * @param client - Axios instance to use.
 * @param method - HTTP verb, POST, PUT or PATCH.
 * @param path - Request path.
 * @param args - Positional body/config arguments.
 * @returns A promise resolving to the response data wrapper.
 */
function requestWithBody<TResponse>(
  client: ApiClient,
  method: 'POST' | 'PUT' | 'PATCH',
  path: string,
  args: [unknown?, RequestConfig?]
): Promise<DataResponse<TResponse>> {
  if (method === 'POST') return client.post<TResponse>(path, ...args);
  if (method === 'PUT') return client.put<TResponse>(path, ...args);
  return client.patch<TResponse>(path, ...args);
}

/**
 * Performs a data request through the shared Axios instance, resolving the
 * default client only when no explicit `client` is provided, and exposes the
 * HTTP status alongside the parsed body.
 *
 * @param method - HTTP verb to use.
 * @param path - Request path.
 * @param options - Request body, config, and optional client instance.
 * @returns A promise resolving to the response status and body.
 */
export async function apiRequestWithStatus<TResponse>(
  method: HttpMethod,
  path: string,
  options: ApiRequestOptions = {}
): Promise<ApiResponse<TResponse>> {
  const { body, client, ...rest } = options;
  const api = client ?? (await getAPI());
  const config: RequestConfig = {};
  if (rest.params !== undefined) config.params = rest.params;
  if (rest.headers !== undefined) config.headers = rest.headers;
  if (rest.priority !== undefined) config.priority = rest.priority;
  if (rest.signal !== undefined) config.signal = rest.signal;
  const hasConfig = Object.keys(config).length > 0;

  const response =
    method === 'GET' || method === 'DELETE'
      ? await requestWithoutBody<TResponse>(
          api,
          method,
          path,
          config,
          hasConfig
        )
      : await requestWithBody<TResponse>(
          api,
          method,
          path,
          bodyArgs(body, config, hasConfig)
        );
  return { status: response.status, data: response.data };
}

/**
 * Performs a data request through the shared Axios instance, resolving the
 * default client only when no explicit `client` is provided.
 *
 * @param method - HTTP verb to use.
 * @param path - Request path.
 * @param options - Request body, config, and optional client instance.
 * @returns A promise resolving to the response body.
 */
export async function apiRequest<TResponse>(
  method: HttpMethod,
  path: string,
  options: ApiRequestOptions = {}
): Promise<TResponse> {
  const response = await apiRequestWithStatus<TResponse>(method, path, options);
  return response.data;
}
