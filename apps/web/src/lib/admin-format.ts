// SPRINT-8: store-local timestamps and currency display — never browser TZ, never raw cents.
export function formatStoreDateTime(iso: string | Date, timeZone: string): string {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZoneName: "short",
  }).format(date);
}

/** Today's calendar date (YYYY-MM-DD) in the store's timezone — never the browser's or UTC. */
export function storeTodayIso(timeZone: string, now = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/**
 * The last `n` store days, oldest first, ending with today in the store's timezone (change 004).
 * Calendar arithmetic on the date itself (at UTC noon), so a DST change never skips or repeats a day.
 */
export function storeLastNDays(
  timeZone: string,
  n: number,
  now = new Date(),
): { from: string; to: string; dates: string[] } {
  const today = storeTodayIso(timeZone, now);
  const [y = 1970, m = 1, d = 1] = today.split("-").map(Number);
  const dates: string[] = [];
  for (let back = n - 1; back >= 0; back -= 1) {
    dates.push(new Date(Date.UTC(y, m - 1, d - back, 12)).toISOString().slice(0, 10));
  }
  return { from: dates[0] ?? today, to: today, dates };
}

/** Store timezones offered in Store settings. Values are IANA names; labels are what staff say. */
export const US_TIMEZONES: ReadonlyArray<{ value: string; label: string }> = [
  { value: "America/New_York", label: "Eastern (New York)" },
  { value: "America/Chicago", label: "Central (Chicago)" },
  { value: "America/Denver", label: "Mountain (Denver)" },
  { value: "America/Phoenix", label: "Mountain, no DST (Phoenix)" },
  { value: "America/Los_Angeles", label: "Pacific (Los Angeles)" },
  { value: "America/Anchorage", label: "Alaska (Anchorage)" },
  { value: "Pacific/Honolulu", label: "Hawaii (Honolulu)" },
];
