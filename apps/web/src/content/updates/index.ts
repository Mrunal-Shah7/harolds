// Change 002 (TR-018): every month's notes, newest first. A new month = a new YYYY-MM.ts file plus one import
// line here; updates.test.ts fails if a month file is not imported or two files claim the same month.
import type { MonthlyUpdate } from "./types";
import m2026_12 from "./2026-12";

export const ALL_UPDATES: readonly MonthlyUpdate[] = [m2026_12].sort((a, b) =>
  a.month < b.month ? 1 : a.month > b.month ? -1 : 0,
);

/** Months that have at least one entry (a month with none is not shown). */
export const SHOWN_UPDATES: readonly MonthlyUpdate[] = ALL_UPDATES.filter((m) => m.entries.length > 0);

/** The newest month with notes, or null when there are none. */
export const LATEST_UPDATE_MONTH: string | null = SHOWN_UPDATES[0]?.month ?? null;
