# Build note: orders-per-day graph in Reports (TR-020, TR-021)

Branch `feature/tr-020-reports-orders-graph`, from `master` (`609f373`). Built 2026-12-11. Merged into `master` locally
without a pull request, on the owner's word (merge `d682b2f`).

## Problem

Reports showed totals and tables only; a manager could not see how busy each day of the past week was
([spec](spec.md)). The Orders tile, labelled "paid in range", also counted unpaid checkouts (TR-021).

## Cause

- No graph existed.
- TR-021: `salesReport` selected orders paid in the range **or** unpaid and created in the range, and counted
  every one (`packages/db/src/admin-reports.ts`, the `OR` in the query and `day.orderCount += 1`).

## Change

- **Database (`packages/db`):**
  - `src/admin-reports.ts`: the report reads only orders with `paidAt` in the range and attributes each to its
    store day of payment; the doc comment says so; the unused `createdAt` select is gone.
  - `src/admin-reports.test.ts`: `rawOrder` fixture helper and three tests ("counts only paid orders",
    "attributes an order paid at 23:30 store time to that store day", "totals equal the sum of the days over seven
    days").
- **Web (`apps/web`):**
  - `src/lib/admin-format.ts`: `storeLastNDays(timeZone, n)`; tests in `admin-format.test.ts` (store today vs UTC,
    month and year end, the autumn clock change).
  - `src/components/admin/OrdersPerDayChart.tsx` (new): seven HTML bars from the existing report endpoint for the
    last seven store days; tap, hover or keyboard focus shows "Sun, Dec 6 · 11 orders · $197.29 sales"; summary line
    with the busiest day; a visually hidden data table; loading and failure states.
  - `src/components/admin/AdminApp.tsx`: Reports gains the "Last 7 days" section above the date pickers.
  - `src/app/(admin)/admin.css`: `.adm-chart*` rules, with a phone layout (graph uses the column's side padding,
    panel across the graph's top).
- **Design file:** `harolds-design-v1_1.html` gains the graph's CSS (copied from `admin.css`) and the graph on the
  Reports screen with invented data. The admin style block was not re-ported as a whole (see "Found while
  building").
- **Docs:** [module 07](../../system-review/07-admin-orders-money.md) (paid-only counts, the graph),
  [smoke checklist](../../system-review/checklists/00-smoke.md) S-18, [plan](plan.md) "Decided while building",
  triage TR-022.

## How it was checked

- **Commands (2026-12-11, local database):** `npx pnpm@9.15.0 typecheck` exit 0; `npx pnpm@9.15.0 lint` exit 0 with
  12 warnings, none in changed files (one is the temporary walk script, not committed); `npx pnpm@9.15.0 test` exit
  0: 670 tests, 0 failed (db 156, web 256, others unchanged). The three new report tests failed before the fix
  (`actual: 4, expected: 1` and `actual: 3, expected: 2`) and pass after it. `node scripts/check-docs.mjs`:
  `docs: no findings`.
- **Hands-on** (local dev server `web-local-safe`, email and Sentry off; `test-manager@localhost`; 33 paid TEST
  orders spread 3, 7, 11, 0, 4, 6, 2 over Dec 4–10 and one abandoned TEST checkout today, created in the local
  database):
  - **Desktop, Chrome (1536 px):** seven bars 3, 7, 11, 0, 4, 6, 2, oldest left, "Today" last and outlined; hover on
    Sun 6 showed "Sun, Dec 6 · 11 orders · $197.29 sales"; summary "33 orders in the last 7 days · busiest: Sun, Dec
    6 (11)"; the abandoned checkout was not counted. With From/To set to Dec 4–10 and Run, the Orders tile read 33
    and Gross $486.18, the bars' sums; the graph did not change. Keyboard: Tab reached each bar, showed its panel
    and a focus ring.
  - **Phone (375 px, built-in browser mobile emulation; Chrome's window could not be resized):** first walk found
    the "Today" bar outside the graph, a tap opening and at once closing the panel, the panel spilling past the
    graph's right edge, and the hidden table widening the page. All four fixed ("Decided while building"); second
    walk: bars 30 px wide inside the graph, no overlap of labels, tap on Tue 8 and on Today showed the panel inside
    the graph, a tap outside closed it, and the graph added no sideways scroll.
  - **The way back:** the feature only reads; signing out was checked earlier in this session (S-14). A refund
    leaves the bar and gross unchanged by design (gross before refunds); not walked with a real sandbox refund.
  - **Awkward data:** a day with no orders (flat bar, "0"); a 23:30 store-time payment (unit test); a month, year and
    clock-change boundary (unit tests).
- **Run log:** none separate; this note is the record.
- **Test data:** the 34 TEST orders (`clientIdempotencyKey` starting `walk004-`) stay in the local database for the
  change 003 walk, and are removed after it with `packages/db/src/.walk-fixtures.ts clean` (local only; it refuses a
  non-localhost database). Test-created rows in `admin-reports.test.ts` are removed by its own clean-up.

## Found while building

- **TR-022 (open):** on a phone the Reports tiles are wider than the screen and the page scrolls sideways; present
  before this change.
- **Design file drift:** its admin style block already differs from `admin.css` by about 116 lines (the Sprint 17
  shell and later rules were never carried over). Not fixed here; worth its own light change.
- **Chrome autofill:** the owner's Chrome filled its saved back-office email and password into the local sign-in page.
  They were cleared before submitting; the server log shows only test-account sign-ins.

## Not checked

- A real sandbox order and refund feeding the graph (fixtures were inserted directly).
- Safari and a real phone; only Chromium emulation at 375 px.
- The graph with a different store timezone than America/Chicago (covered by the unit tests only).
- Production numbers: the Orders tile will go down on days with unpaid checkouts once released.

## Way back

Revert the merge. No migration and no data change; the report returns to counting unpaid checkouts.
