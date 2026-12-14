---
title: API Request Standard
description: Standardize every data request on one apiRequest primitive with layered guards
status: accepted
date: 2026-12-15
---

# Context

Three data-request patterns coexist in the frontend:

- A positional `apiRequest` used only by `profile.tsx`.
- Sixteen service functions that accept an `AxiosInstance` argument.
- About 116 inline `await getAPI()` call sites.

This spreads axios and proxy configuration across the codebase, makes
instance variants leak into callers, and leaves some requests outside the
shared interceptor chain (limiter, GET retry, error toast, connectivity
reporting).

# Decision

Every data request goes through one primitive, `apiRequest`, defined in the
new module `src/services/api-request.ts`.

1. `apiRequest<TResponse>(method, path, options?)` is the only primitive for
   data requests and the only place that defaults to `getAPI()`. Options:
   `{ body?: unknown; params?: Record<string, unknown>; headers?: Record<string, string>; priority?: 'interactive' | 'background'; signal?: AbortSignal; client?: ApiClient }`.
   It returns `response.data`. The shared interceptor still maps failures to
   `ApiError`. The module lives outside `api.tsx` because `api.tsx` is
   already over 300 lines and existing
   `vi.mock('@/services/api', { getAPI })` tests (including the shared mocks
   in `src/__tests__/mocks`) keep working when `api-request.ts` resolves the
   mocked `getAPI`.
2. `apiRequest` dispatches through the instance method shorthand
   (`get`/`delete(path, config)`, `post`/`put`/`patch(path, body, config)`).
   It drops undefined config keys and trailing undefined arguments, so call
   shapes match today's `API.get(url)` / `API.post(url, body)` and existing
   mocks stay green.
3. `src/services/api.tsx` exports `export type ApiClient = AxiosInstance;`
   and keeps `getAPI` unchanged for instance variants. Only
   `src/services/api.tsx` and `src/services/api-error.ts` may import `axios`,
   including `import type`. Everyone else imports the `ApiClient` type from
   `@/services/api`.
4. Service functions are pure and self-resolving:
   `async function fn(args..., client?: ApiClient)`. The client argument is
   always LAST. Services forward the client:
   `return apiRequest(method, path, { ..., client })`. Public callers pass no
   client.
5. Hooks (`use*`) and components never import axios or `getAPI`. They call
   service functions inside `queryFn`/`mutationFn`. Non-hook pure helpers in
   `src/app`, `src/lib` and `src/utils` are service-shaped and may call
   `apiRequest` directly.
6. Instance variants: `getAPI({ proxy: false })` (admin-api, recommendations,
   appointments, cities) and `getAPI({ proxy: false, multipart: true })`
   (location image upload). The owning SERVICE function resolves the variant
   and passes it as `client` to `apiRequest`. UI code never sees it.
7. Axios rejects every non-2xx response by default, so `response.status` 2xx
   checks on resolved responses are dead and can be dropped. Error-status
   checks on caught errors (`error.response.status` 409/412) keep working
   because `ApiError` keeps `response`.

ESLint layer guard: lives in a new module `eslint-layer-guards.cjs`
(`eslint.config.cjs` is at 299 lines) and is spread into `eslint.config.cjs`.
The guard enforces that:

- `axios` is imported only in `api.tsx` and `api-error.ts`;
- `getAPI` is banned in `src/components`, `src/app` and `src/hooks`;
- tests are exempt.

# Impact

No behavior change, with one accepted exception: `src/services/api/cities.tsx`
now goes through `getAPI({ proxy: false })`, so province, regency and
district fetches gain the shared limiter, GET retry, error toast and
connectivity reporting.

- Requests become uniform and easier to audit; instance variants stay inside
  services and never reach UI code.
- Existing mocks and service call shapes continue to work because
  `apiRequest` resolves the mocked `getAPI` and drops undefined config.
- Dead 2xx status checks are removed; caught-error status checks keep
  working through `ApiError.response`.
- The guard keeps new axios and `getAPI` usage out of UI layers, with an
  allowlist that shrinks as services migrate.
