# Spec: orders-per-day graph in Reports

**Status:** Accepted (owner, 2026-12-10)
**Triage:** [TR-020](../../triage.md) · **Intent:** [intent.md](intent.md) · **Written:** 2026-12-10
**Modules:** [07 Admin: orders and money](../../system-review/07-admin-orders-money.md)
**EGM review:** skipped (owner, 2026-12-10): owner chose to run EGM on spec 003 only

## Summary

`/admin/reports` gains a section "Last 7 days" with a bar graph of paid orders on each of the last seven store
days, today included. Tapping or hovering a day shows its order count and sales.

## What will change

- **Placement:** a new section at the top of Reports, above the date pickers, headed "Last 7 days", with the line
  "Paid orders each day, in {store timezone}." It loads with the page and does not follow the From/To dates.
- **The graph:** seven vertical bars, oldest on the left, today on the right. Under each bar the weekday and date
  ("Thu 4", …, "Wed 10"); today's label reads "Today". Above each bar its count. The tallest bar sets the scale; a
  faint baseline and two or three light gridlines; no chart title inside the graph. Bars in the admin's brand red;
  today's bar in the same colour with a stronger outline. Days with no orders show a flat bar and "0".
- **Detail on tap or hover:** a small panel at the bar: "Wed, Dec 10 · 18 orders · $412.37 sales". "Sales" is
  gross as in the Gross tile: food plus tax, before refunds, without tips (owner, 2026-12-10). On phones the panel
  appears on tap and closes on tapping elsewhere; with a keyboard, each bar can be focused and shows its panel.
- **Summary line under the graph:** "126 orders in the last 7 days · busiest: Sat, Dec 6 (31)".
- **For screen readers:** the graph is labelled "Paid orders per day, last 7 days", and the same numbers are
  available as a table (visually hidden) with Day, Orders and Sales.
- **On phones (390 px):** the graph fills the width; bars stay at least 28 px wide; labels never overlap (weekday
  above the date, smaller type).
- **"Orders" tile (the existing one):** counts paid orders only, as its label "paid in range" says. Today it also
  counts unpaid checkouts created in the range (`salesReport` adds orders with no payment by their creation date),
  so the tile and the graph would disagree. Fixed in this change (TR-021, owner, 2026-12-10): the tile counts
  orders with a payment time in the range. The per-status counts and the CSV's `order_count` follow the same rule.

## What will not change

- **The From/To report's money tiles, the By-item table and reconciliation:** unchanged. Only the order count
  (tile and CSV column) changes, as above.
- **Who can see Reports:** managers and owners.
- **How money is computed:** stored cents only; tax is never recomputed.

## Rules and edge cases

- **Days:** store days in the store's timezone; an order belongs to the day it was paid. A day that is 23 or 25
  hours long (clock change) is still one bar.
- **Which orders count:** every order with a payment time, whatever its status now (refunded and cancelled paid
  orders included, as in the Gross tile).
- **A brand-new store with no orders:** seven flat bars at 0 and "No paid orders in the last 7 days."
- **One very busy day:** the scale follows the tallest bar; small days stay visible as at least a sliver when they
  are above 0.
- **Timezone changed in Store settings:** the graph redraws for the new zone on the next load, as the rest of
  Reports does.
- **Loading or failure:** a grey placeholder of the graph's size while loading; on failure the line "Could not
  load the last 7 days." and the rest of the page still works.

## Alternatives considered

- **Follow the From/To dates:** more flexible, but the owner chose a fixed last 7 days (2026-12-10).
- **A charting library:** quick to start, but adds tens of kilobytes to the admin bundle and its own styling to
  fight; one bar graph is small enough to draw directly in the page's own colours. The plan decides.
- **A line graph:** reads trends well, but seven separate days read more clearly as bars, especially on a phone.

## Risks and limits

- **The graph and the tiles disagreeing:** avoided by using the same "paid" rule and the same day boundaries;
  this change fixes the existing tile's count.
- **Misreading sales:** the panel says "sales" and the lead text defines it (food plus tax, before refunds).

## Acceptance criteria

| ID | When | Then | Checked by |
|---|---|---|---|
| AC-1 | Reports opens with paid orders on several of the last 7 days and one unpaid checkout today | Seven bars, oldest left; each count equals that day's paid orders; the unpaid checkout is not counted | Unit test of the per-day query; checklist row |
| AC-2 | An order is paid at 11:30 PM store time | It counts on that store day, not the next UTC day | Unit test |
| AC-3 | A bar is tapped (phone) or hovered (desktop) | The panel shows weekday, date, count and gross sales in dollars and cents | Checklist row |
| AC-4 | A day has no orders | Its bar is flat and labelled 0 | Unit test; checklist row |
| AC-5 | From/To is changed and Run pressed | The graph does not change | Checklist row |
| AC-6 | The page is opened at 390 px | The graph fits without sideways scrolling and labels do not overlap | Checklist row in Chrome |
| AC-7 | A screen reader or keyboard user reaches the graph | The bars are focusable and the numbers are available as a table | Checklist row |
| AC-8 | For the same 7 days set in From/To | The Orders tile equals the sum of the bars | Unit test |
| AC-9 | Any UI change | `harolds-design-v1_1.html` shows the graph on desktop and phone | Review of the design file |

## Concerns

- The existing Orders tile counts unpaid checkouts despite its "paid in range" label (logged as TR-021). The graph
  follows the label. Fixing the tile changes a number managers already read (owner agreed, 2026-12-10).
- The design file must gain the graph in the same change.

## Questions for the owner

1. Should "sales" in the tap panel be gross (food plus tax, like the Gross tile) or the order totals customers
   paid (including tips)? Recommended: gross, matching the tile.
   **Answer (owner, 2026-12-10):** gross.
2. Fix the Orders tile so it counts paid orders only, as its label says, in this change? Recommended: yes.
   **Answer (owner, 2026-12-10):** yes, in this change.

## Revisions

None.
