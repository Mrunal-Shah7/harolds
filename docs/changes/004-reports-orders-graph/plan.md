# Plan: orders-per-day graph in Reports

**Status:** Merged (merge `d682b2f`, no pull request, owner's word)
**Triage:** [TR-020](../../triage.md), [TR-021](../../triage.md) · **Spec:** [spec.md](spec.md) · **Branch:** `feature/tr-020-reports-orders-graph` from `master`
**EGM review:** skipped (owner, 2026-12-10): owner chose to run EGM on plan 003 only

## Detailed Implementation Plan

### Files that change

| File | Change |
|---|---|
| `packages/db/src/admin-reports.ts` | edited: `salesReport` selects only orders with `paidAt` in the range (drop the `paidAt: null, createdAt` branch of the `OR`), so `orderCount`, `countsByStatus` and the CSV `order_count` count paid orders only (TR-021). Update the doc comment above it |
| `packages/db/src/admin-reports.test.ts` | edited: new test "counts only paid orders": one paid order and one `AWAITING_PAYMENT` order (no `paidAt`, same day) give `orderCount` 1; and "attributes by store day": an order paid at 23:30 store time counts on that day |
| `apps/web/src/lib/admin-format.ts` | edited: add `storeLastNDays(timeZone, n, now?)` returning `{ from, to, dates }` (ISO dates, oldest first, `to` = store today), built from `storeTodayIso` with calendar arithmetic (no clock-change drift) |
| `apps/web/src/lib/admin-format.test.ts` | edited: `storeLastNDays` gives 7 dates ending today in the store's zone, across a month end and a DST change |
| `apps/web/src/components/admin/OrdersPerDayChart.tsx` | new: client component. Props `{ timezone }`. Fetches `/api/internal/admin/reports?from=…&to=…` for the last 7 store days (existing endpoint, no new route), reads `days[].orderCount` and `days[].grossSalesCents`. Draws the bars as HTML elements (`<ol>` of `<li><button>`), heights as a percentage of the tallest day, counts above, labels below ("Thu 4"; today "Today"). Selected bar shows the panel "Wed, Dec 10 · 18 orders · $412.37 sales" (`formatCents`). A visually hidden `<table>` with Day, Orders, Sales. Summary line "126 orders in the last 7 days · busiest: Sat, Dec 6 (31)" (no "busiest" when all are 0; then "No paid orders in the last 7 days."). Loading placeholder; failure line "Could not load the last 7 days." |
| `apps/web/src/components/admin/AdminApp.tsx` | edited: `ReportsView` renders a "Last 7 days" section with the line "Paid orders each day, in {timezone}." and `<OrdersPerDayChart timezone={timezone} />` above the date pickers |
| `apps/web/src/app/(admin)/admin.css` | edited: `.adm-chart*` rules: bar track, bar `var(--brand)` (the site's brand red), selected bar `var(--brand-hover)`, today a 2 px `var(--ink)` outline, labels, panel, focus ring, the 28 px minimum bar width, phone layout (labels two lines, smaller type) |
| `harolds-design-v1_1.html` | edited: Reports screen gains the graph (desktop and the 390 px phone view); the admin `<style>` block re-ported from `admin.css` |
| `docs/system-review/07-admin-orders-money.md` | edited with the build: the graph, the paid-only count |

Migrations: none.

### Order of work

1. TR-021 first: change the `salesReport` query and the comment; add the two tests. Typecheck, `packages/db` tests
   (local database), lint.
2. `storeLastNDays` and its tests.
3. `OrdersPerDayChart.tsx` and the CSS; mount it in `ReportsView`. Typecheck, lint, web tests.
4. Walk it in Chrome at 1280 px and 390 px (see Proof); fix layout.
5. Design file: add the graph and re-port the admin style block.
6. Module 07 review, build note, smoke checklist row S-18 extended ("the graph shows the last 7 store days").

### Risks

- **The Orders tile number drops for managers** on days with abandoned checkouts. Expected (TR-021, owner agreed);
  noted in the December updates entry (change 002). Riskiest step: 1, since it changes a figure in use.
- **Day boundaries:** a wrong zone puts late-evening orders on the next day. Covered by the 23:30 test.
- **Bar colours unreadable in contrast:** labels are text in the page's ink colour, not on the bar.
- **Report endpoint cost:** it already loads every order in the range with lines; 7 days at ~100 orders a week is
  small.

### Proof

| Criterion | Shown by |
|---|---|
| AC-1 | `admin-reports.test.ts` "counts only paid orders"; checklist row S-18 |
| AC-2 | `admin-reports.test.ts` "attributes by store day" |
| AC-3 | Checklist: tap (390 px) and hover (desktop) a bar |
| AC-4 | `admin-format.test.ts`; checklist: a day with 0 |
| AC-5 | Checklist: change From/To, Run; graph unchanged |
| AC-6 | Checklist in Chrome at 390 px |
| AC-7 | Checklist: Tab to each bar; the hidden table read in the accessibility tree |
| AC-8 | `admin-reports.test.ts`: `totals.orderCount` equals the sum of `days[].orderCount` for a 7-day range |
| AC-9 | Design file opened and compared |

Commands: `typecheck`, `lint`, `test` (local database). Hands-on: local dev server (`web-local-safe`), Chrome,
sign in as `test-manager@localhost`, Reports at 1280 px and 390 px; place one sandbox order (TEST name,
`@example.test`) and see today's bar go up by one; the way back: refund that order in admin and see the bar keep
it (gross before refunds), then sign out.

### Rejected alternatives

- **A chart library (Recharts, Chart.js):** 40–100 kB more in the admin bundle and its own styling to fight, for
  seven bars.
- **SVG drawing:** works, but HTML bars get text wrapping, focus and phone layout from CSS for free.
- **A new `/reports/daily` endpoint:** the existing report already returns per-day counts and gross.

## Decided while building

- **Design file:** only the graph's CSS (copied verbatim from `admin.css`) and markup were added to the admin
  `<style>` block and the Reports screen. The block as a whole was not re-ported: it already differs from `admin.css`
  by about 116 lines (the Sprint 17 shell and later changes were never carried over), and re-porting it would change
  the design file's own layout. Noted in the build note.
- **Phone layout:** at 375 px seven 28 px bars did not fit inside the graph's padding. On phones the graph uses the
  main column's side padding (`margin-inline: -12px`) and a 3 px gap, so the bars stay at least 28 px (30 px seen).
  The day panel spans the graph's top on phones instead of following its bar, which would spill out of the graph.
- **Tap behaviour:** a tap fires `mouseenter` then `click`; a toggling click closed the panel the tap had just
  opened, so a click only selects, and tapping outside or on another bar closes or moves it.
- **Hidden data table:** wrapped in a `div.sr-only`, because a `<table>` ignores `width: 1px` and widened the page.
- **Reports query:** the `createdAt` field is no longer selected (unused once only paid orders are read).
