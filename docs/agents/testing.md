---
title: Testing Guide
description: Test layers, environments, query rules, i18n checks and lint guards
date: 2026-06-11
---

# Test Layers

Vitest runs two projects, configured in `@vitest.config.ts`:

- `unit`: Node environment with per-file isolation, no setup file. Covers
  `*.test.ts`.
- `dom`: jsdom with `@src/__tests__/setup.ts`. Covers `*.test.tsx` and the
  explicit `DOM_TS_TESTS` list.

Keep pure logic in Node. Components and hooks that render belong in jsdom.
Write a few page-flow tests per feature and mock heavy children inside them.
A flow test should prove navigation, state or submitted data, not every child.

# Opting a `.ts` Test into the DOM

`*.test.ts` files run in Node. If a `.ts` test needs `window`, `document`,
`localStorage` or `renderHook`, add its glob or path to `DOM_TS_TESTS` in
`@vitest.config.ts`. Prefer renaming to `.test.tsx` when the test renders.
`out/**` and `.next/**` are excluded from both projects.

# Query Priority

Query by role and accessible name first:

```ts
screen.getByRole('button', { name: common.save });
```

Use `getByLabelText`, `getByPlaceholderText` and `getByText` when roles do not
apply. Use `getByTestId` only as a last resort. Prefer `toBeDisabled`,
`toHaveAttribute('aria-expanded', 'true')` and handler spies over styling or
markup checks.

# Do Not Assert

- Tailwind classes or computed colour values.
- Literal copy that is not logic output. Read it from the message catalog or
  assert the translated value.
- DOM structure such as wrapper counts, tag names or child order.
- Source or config file text. Those guards live in ESLint, not tests.

Assert behavior instead: rendered role and name, aria state, disabled state,
callback arguments and visible state changes.

# i18n Testing

Four suites cover translation behavior:

- `messages-parity.test.ts`: every namespace has the same keys in `en` and
  `id`, with no retired keys.
- `messages-parity-guard.test.ts`: the parity helper itself detects missing,
  extra and array-valued keys.
- `request.test.ts`: request config loads the right locale, resolves fallback
  and returns the complete namespace set.
- `locale-provider.test.tsx`: provider switching updates rendered copy,
  `document.documentElement.lang` and the locale cookie.

Untranslated strings are ESLint's job, not a test's. Three guard groups in
`@eslint-guards.cjs` enforce this:

- `react/jsx-no-literals` for displayed JSX text.
- Guarded-attribute and toast selectors for `placeholder`, `title`,
  `aria-label`, `alt`, `label`, `ctaLabel`, `subtitle`, `description` and
  toast text.
- Raw colour selectors for hex values, legacy variables and off-scale
  utilities.

Existing violations are ratcheted in `eslint-suppressions.json`. Do not add
new entries by hand. When you fix a suppressed violation, run:

```sh
npx eslint src --prune-suppressions
```

# Timers and User Events

Never wait on real time. Use `vi.useFakeTimers()` and
`await vi.advanceTimersByTimeAsync(ms)` for backoff, debounce and polling.
Restore real timers with `vi.useRealTimers()` in `afterEach`.

Use `setupUser()` from `@src/__tests__/user-event.ts` for interactions. It
creates a user-event instance with `delay: null`, avoiding per-keystroke waits.

# Imports

Do not use barrel imports of heavy libraries. Import from the concrete module,
for example `date-fns/locale/id` instead of `date-fns/locale`. A barrel pulls
every locale into the file and dominates parallel test time.
