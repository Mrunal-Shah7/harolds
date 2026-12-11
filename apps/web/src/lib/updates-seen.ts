// Change 002 (TR-018): whether the admin "Updates" menu entry shows its "New updates" dot.

/** True when there are notes and this admin has not yet opened the newest month ("YYYY-MM" compares as text). */
export function isUpdateNew(latest: string | null, seen: string | null | undefined): boolean {
  if (!latest) return false;
  return !seen || latest > seen;
}
