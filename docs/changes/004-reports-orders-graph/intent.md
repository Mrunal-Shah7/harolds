# Intent: orders-per-day graph in Reports

**Status:** Accepted (owner, 2026-12-10)
**Triage:** [TR-020](../../triage.md) · **Raised by:** Owner · **Written:** 2026-12-10 by Claude, with the owner
**From:** none
**Build order:** none

## Problem

Reports shows totals and tables only. A manager cannot see at a glance how busy each day of the past week was, or
spot a slow or unusually busy day, without running the report day by day.

## Proposed outcome

- Reports shows one clear, good-looking graph: the number of paid orders on each of the last 7 days (today and the
  6 days before), as store days in the store's timezone.
- Tapping or hovering a day shows that day's order count and sales.
- The graph always covers the last 7 days, whatever dates the report above it is set to.
- It is the first of several insight graphs the owner wants later; only this one is built now.

## Affected users and systems

- **Users:** managers and owners of each branch, in the admin panel, mostly on phones.
- **Modules:** [07 Admin: orders and money](../../system-review/07-admin-orders-money.md).
- **Outside systems:** none.

## Constraints

- "Paid orders" follows the same rule as the report's existing "Orders · paid in range" tile, so the two never
  disagree for the same days.
- Store days, not the browser's or UTC days.
- Readable at phone width, in the admin's colours, and accessible (the numbers are available as text, not only as
  bars).

## Open questions

1. Whether "sales" in the tap detail is gross (food plus tax) or net, matching one of the existing tiles. Answered
   in the spec.
2. Whether days with no orders show as an empty bar labelled 0. Assumed yes.

## Revisions

None.
