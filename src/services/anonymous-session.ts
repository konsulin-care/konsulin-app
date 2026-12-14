'use client';
/* eslint-disable @typescript-eslint/no-unsafe-return */

import { ANONYMOUS_SESSION_IDENTIFIER_SYSTEM } from '@/constants/anonymous-session';
import { getAPI, type ApiClient } from '@/services/api';
import { apiRequest } from '@/services/api-request';
import { Identifier } from 'fhir/r4';

type AnonymousSessionResponse = {
  token?: string;
  guest_id?: string;
};

/** localStorage key holding the guest claim deadline for the anonymous session. */
export const ANON_SESSION_EXPIRY_KEY = 'konsulin.anonSession.expiry';

/** Decodes the payload of a JWT token without verification. */
export const decodeJwtPayload = (
  token: string
): Record<string, unknown> | null => {
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(
      base64.length + ((4 - (base64.length % 4)) % 4),
      '='
    );
    const json = atob(padded);
    return JSON.parse(json);
  } catch {
    return null;
  }
};

/**
 * Resolves the guest ID from a session token claim or the response body.
 *
 * @param token - anonymous session token
 * @param guestIdFromResponse - fallback guest ID from the response body
 * @returns the guest ID or an empty string when none can be resolved
 */
const resolveGuestId = (token: string, guestIdFromResponse: string): string => {
  if (token) {
    const decoded = decodeJwtPayload(token);
    const claim = decoded?.guest_id;
    if (typeof claim === 'string') return claim;
  }
  return guestIdFromResponse;
};

/**
 * Ensures an anonymous session exists, creating one if needed.
 * Returns the resolved guest ID from the session token or response body.
 *
 * @param forceNew - force creation of a fresh anonymous session
 * @param client - optional API client override
 * @returns the resolved guest ID
 */
export const ensureAnonymousSession = async (
  forceNew = false,
  client?: ApiClient
): Promise<string> => {
  const api = client ?? (await getAPI());
  const params = forceNew ? { force_new: 'true' } : undefined;
  const data = await apiRequest<{ data?: AnonymousSessionResponse }>(
    'POST',
    '/api/v1/auth/anonymous-session',
    { params, client: api }
  );

  const payload = data?.data ?? {};
  const token = payload.token?.trim() ?? '';
  const guestIdFromResponse = payload.guest_id?.trim() ?? '';
  const guestId = resolveGuestId(token, guestIdFromResponse);

  if (!guestId) {
    throw new Error('Failed to resolve guest_id from anonymous session');
  }

  persistSessionExpiry(token, guestId);
  return guestId;
};

/**
 * Persists the guest claim deadline derived from the token `exp` claim.
 * Silently ignores missing storage or storage write errors.
 */
const persistSessionExpiry = (token: string, guestId: string): void => {
  if (!token) return;

  const decoded = decodeJwtPayload(token);
  const exp = decoded?.exp;
  if (typeof exp !== 'number' || !Number.isFinite(exp)) return;

  try {
    const storage = globalThis.localStorage;
    if (!storage) return;
    storage.setItem(
      ANON_SESSION_EXPIRY_KEY,
      JSON.stringify({ guestId, expiresAt: exp * 1000 })
    );
  } catch {
    // Storage may be unavailable (private mode, quota); the session still works.
  }
};

/**
 * Reads the persisted anonymous session deadline.
 * Returns the stored `expiresAt` when it is a finite number, otherwise null.
 */
export const readAnonymousSessionExpiry = (): number | null => {
  try {
    const storage = globalThis.localStorage;
    if (!storage) return null;
    const raw = storage.getItem(ANON_SESSION_EXPIRY_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const expiresAt = (parsed as { expiresAt?: unknown }).expiresAt;
    return typeof expiresAt === 'number' && Number.isFinite(expiresAt)
      ? expiresAt
      : null;
  } catch {
    return null;
  }
};

/**
 * Claims the anonymous session for the authenticated user.
 *
 * @param signal - optional abort signal for the claim request
 * @param client - optional API client override
 */
export const claimAnonymousSession = async (
  signal?: AbortSignal,
  client?: ApiClient
): Promise<void> => {
  await apiRequest('PATCH', '/api/v1/auth/anonymous/claim', {
    body: null,
    signal,
    client
  });
};

/** Builds a FHIR Identifier for the anonymous session guest ID. */
export const buildAnonymousIdentifier = (guestId: string): Identifier => {
  return {
    system: ANONYMOUS_SESSION_IDENTIFIER_SYSTEM,
    value: guestId
  };
};
