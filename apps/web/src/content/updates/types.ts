// Change 002 (TR-018): the shape of one month's notes on the admin "Updates" page.
// Each month lives in its own file (YYYY-MM.ts) beside this one, so editing one month never touches another.

export type UpdateTag = "New" | "Improved" | "Fixed";

/** Where the change shows: the admin panel, or the website guests use. */
export type UpdateArea = "Back office" | "Website";

export type UpdateEntry = {
  tag: UpdateTag;
  area: UpdateArea;
  /** One short line. */
  title: string;
  /** One or two sentences: what it means for the store. No file names, ticket IDs or customer data. */
  text: string;
  /** Optional: where to find it, e.g. "Admin → Store". */
  where?: string;
};

export type MonthlyUpdate = {
  /** "YYYY-MM"; must equal the file's name. */
  month: string;
  entries: UpdateEntry[];
};
