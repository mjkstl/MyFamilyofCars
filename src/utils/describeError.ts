/**
 * Turns anything thrown into readable text for the screen.
 *
 * Why one shared helper: Supabase errors are plain objects
 * ({ message, code, details, hint }), not `Error` instances. The Family
 * Tree screen's own copy did `String(err)` for them, so "Reset invite
 * link" showed "[object Object]" on Malcolm's iPhone (2026-11-29) and
 * hid the real cause. Add Car had a better copy; both now use this one.
 */
export function describeError(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  if (err && typeof err === 'object') {
    const e = err as { message?: unknown; code?: unknown; details?: unknown };
    if (typeof e.message === 'string' && e.message) {
      const code = typeof e.code === 'string' && e.code ? ` (${e.code})` : '';
      return `${e.message}${code}`;
    }
    if (typeof e.details === 'string' && e.details) return e.details;
  }
  if (typeof err === 'string' && err) return err;
  return 'Something went wrong. Please try again.';
}
