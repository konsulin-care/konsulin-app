/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument */
import {
  getRetryDelayMs,
  isRateLimited,
  shouldRetryRequest
} from '@/lib/api-retry';
import { reportRequestOutcome } from '@/lib/connectivity';
import { clearUserData } from '@/lib/indexeddb';
import {
  requestLimiter,
  type ReleaseSlot,
  type RequestPriority
} from '@/lib/request-limiter';
import axios, { AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import type { Patient, Practitioner } from 'fhir/r4';
import { toast } from 'react-toastify';
import { ApiError, parseAxiosError } from './api-error';
import type { RoleProfile } from './role-profiles';

declare module 'axios' {
  interface AxiosRequestConfig {
    /** Explicit limiter queue; overrides the URL-based priority heuristic. */
    priority?: RequestPriority;
  }
}

/** Type of an Axios instance returned by {@link getAPI}. */
export type ApiClient = AxiosInstance;

export interface UserProfile {
  userId: string;
  role_name?: string;
  roles?: string[];
  email?: string;
  phoneNumber?: string;
  fullname?: string;
  profile_picture?: string;
  fhirId?: string;
  organizationId?: string;
  profile_complete?: boolean;
  roleProfiles?: Record<string, RoleProfile | null>;
  fullProfile?: Patient | Practitioner;
  cachedAt?: number;
}

let apiInstance: AxiosInstance | null = null;
let apiDirectInstance: AxiosInstance | null = null;
let apiDirectMultipartInstance: AxiosInstance | null = null;
let currentUserId: string | null = null;

/** Returns the current user ID set during auth. */
export function getCurrentUserId(): string | null {
  return currentUserId;
}

/** Sets the current user ID for use in API error handlers. */
export function setCurrentUserId(id: string | null) {
  currentUserId = id;
}

/** Return the cached instance for the given config combination, or null. */
function getCachedInstance(
  proxy: boolean,
  multipart: boolean
): AxiosInstance | null {
  if (proxy && !multipart) return apiInstance;
  if (!proxy && !multipart) return apiDirectInstance;
  if (!proxy) return apiDirectMultipartInstance;
  return null;
}

/**
 * Get or create a singleton Axios instance.
 *
 * @param options - Optional. Set `{ proxy: false }` to create an instance that
 *   targets the Go BFF directly (no `/proxy` prefix). Set `{ multipart: true }`
 *   (requires `proxy: false`) to omit the `Content-Type: application/json`
 *   header so Axios sends FormData as multipart instead of serializing to JSON.
 *   Defaults to `{ proxy: true, multipart: false }`.
 * @returns A Promise resolving to the Axios instance.
 */
export function getAPI(options?: {
  proxy?: boolean;
  multipart?: boolean;
}): Promise<AxiosInstance> {
  const opts = options || {};
  const useProxy = opts.proxy !== false;
  const useMultipart = opts.multipart === true;

  const cached = getCachedInstance(useProxy, useMultipart);
  if (cached) return Promise.resolve(cached);

  // eslint-disable-next-line import/no-named-as-default-member
  const instance = axios.create({
    baseURL: useProxy ? '/proxy' : '',
    headers: useMultipart ? {} : { 'Content-Type': 'application/json' }
  });

  // Authorization header injected by Go SSR proxy (reads sAccessToken cookie).
  // SuperTokens SDK global interceptors handle 401 + token refresh automatically.

  setupLimiterInterceptors(instance);
  setupResponseInterceptor(instance);

  if (useProxy && !useMultipart) {
    apiInstance = instance;
  } else if (!useProxy && !useMultipart) {
    apiDirectInstance = instance;
  } else if (!useProxy) {
    apiDirectMultipartInstance = instance;
  }

  return Promise.resolve(instance);
}

/** Request config with the retry counter attached by the interceptor. */
type RetryableConfig = InternalAxiosRequestConfig & {
  _retryCount?: number;
};

/** Request config carrying the limiter slot held for the in-flight request. */
interface LimitedConfig extends InternalAxiosRequestConfig {
  _releaseSlot?: ReleaseSlot;
}

/** Default cooldown applied to a 429 that carries no usable Retry-After header. */
const DEFAULT_PAUSE_MS = 1000;

/**
 * Reads the `Retry-After` header (seconds or HTTP-date) as a pause in
 * milliseconds, falling back to {@link DEFAULT_PAUSE_MS} when absent.
 *
 * @param headers - Response headers from the failed request.
 * @returns The cooldown length in milliseconds.
 */
function retryAfterPauseMs(headers: unknown): number {
  if (typeof headers !== 'object' || headers === null) return DEFAULT_PAUSE_MS;
  const record = headers as Record<string, unknown>;
  const raw = record['retry-after'] ?? record['Retry-After'];
  if (typeof raw !== 'string' && typeof raw !== 'number') {
    return DEFAULT_PAUSE_MS;
  }
  const value = String(raw).trim();
  if (/^\d+$/.test(value)) return Number(value) * 1000;
  const dateMs = Date.parse(value);
  if (Number.isNaN(dateMs)) return DEFAULT_PAUSE_MS;
  return Math.max(0, dateMs - Date.now());
}

/** URL fragment marking a request as an aggregate count, i.e. background work. */
const BACKGROUND_URL_MARKER = '_summary=count';

/**
 * Decides the limiter queue for a request. An explicit `priority` on the
 * request config wins; otherwise aggregate count queries are background and
 * everything else is interactive.
 *
 * @param config - Request config carrying the URL and optional priority.
 * @returns The priority queue the request joins.
 */
function priorityOf(config: {
  url?: string;
  priority?: RequestPriority;
}): RequestPriority {
  if (config.priority === 'background' || config.priority === 'interactive') {
    return config.priority;
  }
  return config.url?.includes(BACKGROUND_URL_MARKER)
    ? 'background'
    : 'interactive';
}

/**
 * Gates every request through the shared limiter so a burst (login, claim,
 * role-change refetch) cannot exceed the backend's per-client rate limit.
 * The slot is released by the response interceptor installed here, which runs
 * before the retry interceptor so backoff happens outside a held slot.
 *
 * @param instance - The Axios instance to instrument.
 */
function setupLimiterInterceptors(instance: AxiosInstance) {
  instance.interceptors.request.use(async config => {
    const limited = config as LimitedConfig;
    limited._releaseSlot = await requestLimiter.acquire(priorityOf(config));
    return limited;
  });

  /** Frees the slot held by a finished attempt before retry logic runs. */
  const releaseSlot = (config: unknown): void => {
    const limited = config as LimitedConfig | undefined;
    const release = limited?._releaseSlot;
    if (!limited || !release) return;
    delete limited._releaseSlot;
    release();
  };

  instance.interceptors.response.use(
    response => {
      releaseSlot(response.config);
      return response;
    },
    error => {
      releaseSlot((error as { config?: unknown }).config);
      return Promise.reject(error);
    }
  );
}

/** Attach the shared response interceptor to an Axios instance. */
function setupResponseInterceptor(instance: AxiosInstance) {
  instance.interceptors.response.use(
    response => {
      reportRequestOutcome(true);
      return response;
    },
    error => {
      const config = error.config as RetryableConfig | undefined;
      const retryCount = config?._retryCount ?? 0;

      // A 429 means the backend budget is spent: hold the whole queue for the
      // Retry-After window so the burst does not turn into a retry storm.
      if (isRateLimited(error)) {
        const headers = (error as { response?: { headers?: unknown } }).response
          ?.headers;
        requestLimiter.pause(retryAfterPauseMs(headers));
      }

      // Retry idempotent GETs (network failures / 5xx) with backoff before
      // surfacing the error, so toasts and the auth redirect only fire once
      // the retry budget is exhausted.
      if (shouldRetryRequest(error, config, retryCount)) {
        /** Waits for the backoff delay, then re-issues the request with the retry counter bumped. */
        const retryAfterBackoff = async (): Promise<unknown> => {
          await new Promise(resolve =>
            setTimeout(resolve, getRetryDelayMs(retryCount, error))
          );
          if (config) {
            config._retryCount = retryCount + 1;
          }
          return instance.request(config as InternalAxiosRequestConfig);
        };
        return retryAfterBackoff();
      }

      reportRequestOutcome(false);

      const { errorMessage, isExpiredToken, isMissingToken } =
        parseAxiosError(error);

      const requestUrl: string =
        (error.config?.url as string | undefined) ?? '';
      const isFhirRequest = requestUrl.startsWith('/fhir/');
      const isAuthEndpoint = requestUrl.startsWith('/api/v1/auth/');

      // Show toast for non-FHIR errors; FHIR 401s are often permission errors,
      // not actual token expiry, and showing toasts for every FHIR 401 is noisy.
      if (!isFhirRequest) {
        toast.error(errorMessage, {
          position: 'top-right',
          autoClose: 2500,
          hideProgressBar: false,
          closeOnClick: true,
          pauseOnHover: true,
          draggable: true,
          progress: undefined
        });
      }

      // Only clear user data / redirect for actual auth endpoint failures,
      // not for FHIR data access errors (e.g., Person resource 401).
      if ((isExpiredToken || isMissingToken) && isAuthEndpoint) {
        setTimeout(() => {
          try {
            // Hard navigation on token expiry: the router is not reachable
            // from this module-scope interceptor, and replace() avoids
            // leaving a dead-session page in the history stack.
            window.location.replace('/');
          } catch (err) {
            console.error('Failed to redirect to home:', err);
          }
        }, 1000);
        clearUserData(currentUserId ?? 'guest').catch(console.error); // eslint-disable-line promise/no-promise-in-callback
      }

      if (process.env.NODE_ENV !== 'production') {
        console.info('API error:', {
          url: requestUrl,
          isFhirRequest,
          isAuthEndpoint,
          error
        });
      }

      return Promise.reject(new ApiError(error));
    }
  );
}

/** Performs an API request and returns the response data. */
export async function apiRequest<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  endpoint: string,
  data?: Record<string, unknown>,
  params?: Record<string, unknown>
): Promise<T> {
  const API = await getAPI();

  const response = await API.request<T>({
    method,
    url: endpoint,
    data,
    params
  });
  return response.data;
}
