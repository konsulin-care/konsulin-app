import enAdmin from '@/messages/en/admin.json';
import enAssessment from '@/messages/en/assessment.json';
import enAuth from '@/messages/en/auth.json';
import enCommon from '@/messages/en/common.json';
import enHome from '@/messages/en/home.json';
import enInterpretation from '@/messages/en/interpretation.json';
import enInterview from '@/messages/en/interview.json';
import enPageHeader from '@/messages/en/page-header.json';
import enProfile from '@/messages/en/profile.json';
import enResearch from '@/messages/en/research.json';
import enToast from '@/messages/en/toast.json';

/** Per-namespace English messages keyed by namespace name. */
const NAMESPACE_MESSAGES: Record<string, unknown> = {
  admin: enAdmin,
  assessment: enAssessment,
  auth: enAuth,
  common: enCommon,
  home: enHome,
  interpretation: enInterpretation,
  interview: enInterview,
  'page-header': enPageHeader,
  profile: enProfile,
  research: enResearch,
  toast: enToast
};

/**
 * Reads an own property from a record by variable key.
 *
 * Single documented suppression for the four Codacy object-injection sinks
 * in this file: keys are developer-defined namespace/message names from test
 * fixtures, never user input, and Object.hasOwn blocks prototype-chain access.
 *
 * @param record - Object to read from.
 * @param key - Property name to look up.
 * @returns The own-property value, or undefined if absent.
 */
function pick(record: object, key: string): unknown {
  if (!Object.hasOwn(record, key)) {
    return undefined;
  }
  return (record as Record<string, unknown>)[key]; // NOSONAR: documented above; guarded by Object.hasOwn
}

/**
 * Resolves the message tree for a namespace argument.
 *
 * An undefined or empty namespace resolves against the namespace root, which
 * mirrors components calling useTranslations() with no argument. A namespace
 * with no English catalog is a test bug, so it throws instead of borrowing the
 * common catalog.
 *
 * @param namespace - Namespace name passed to useTranslations.
 * @returns The message tree for that namespace.
 */
function resolveMessages(namespace?: string): Record<string, unknown> {
  if (namespace === undefined || namespace === '') {
    return NAMESPACE_MESSAGES;
  }
  const messages = pick(NAMESPACE_MESSAGES, namespace);
  if (messages === undefined) {
    throw new Error(
      `Unknown message namespace "${namespace}" in a test: no src/messages/en/${namespace}.json`
    );
  }
  return messages as Record<string, unknown>;
}

/**
 * Builds the failure for a key that resolves to no message.
 *
 * @param namespace - Namespace name passed to useTranslations.
 * @param key - Dotted message key asked for by the component.
 * @returns The error to throw.
 */
function missingMessage(namespace: string | undefined, key: string): Error {
  if (namespace === undefined || namespace === '') {
    return new Error(`MISSING_MESSAGE in test: "${key}"`);
  }
  return new Error(
    `MISSING_MESSAGE in test: "${namespace}.${key}" is not in src/messages/en/${namespace}.json`
  );
}

/** Signature of the t() function returned by useTranslations. */
export type TestTranslate = (
  key: string,
  values?: Record<string, string | number>
) => string;

/**
 * Creates a useTranslations mock that resolves dotted keys and {placeholder}
 * values from the real English message JSON for the requested namespace.
 *
 * An unknown namespace, or a key that no catalog holds, throws: a component
 * asking for a message that does not exist is a test failure, not a silently
 * rendered key path.
 *
 * @returns A useTranslations-compatible function taking an optional namespace.
 */
export function createUseTranslationsMock(): (
  namespace?: string
) => TestTranslate {
  return (namespace?: string) =>
    (key: string, values?: Record<string, string | number>) => {
      const messages = resolveMessages(namespace);
      const deep = key
        .split('.')
        .reduce<unknown>(
          (node, part) =>
            node && typeof node === 'object' ? pick(node, part) : undefined,
          messages
        );
      // next-intl falls back to the full dotted key as a flat lookup.
      const flat = pick(messages as object, key);
      const found = typeof deep === 'string' ? deep : flat;
      if (typeof found !== 'string') {
        throw missingMessage(namespace, key);
      }
      return found.replace(/\{(\w+)\}/g, (_, name: string) => {
        const value = values === undefined ? undefined : pick(values, name);
        return String(
          typeof value === 'string' || typeof value === 'number' ? value : ''
        );
      });
    };
}
