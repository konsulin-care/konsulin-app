import userEvent from '@testing-library/user-event';

/**
 * Creates a user-event instance without per-keystroke delays.
 *
 * @returns A user-event instance for fast typing in tests.
 */
export function setupUser(): ReturnType<typeof userEvent.setup> {
  return userEvent.setup({ delay: null });
}
