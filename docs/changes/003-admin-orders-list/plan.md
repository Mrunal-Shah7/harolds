# Plan: every paid order on one paginated admin list, expandable in place

**Status:** Merged (merge `f1f9d4d`, no pull request, owner's word)
**Triage:** [TR-019](../../triage.md) · **Spec:** [spec.md](spec.md) · **Branch:** `feature/tr-019-admin-orders-list` from `master` (after change 004 is merged; from `feature/tr-020-reports-orders-graph` if it is not yet)
**EGM review:** plan 2026-12-10: 2 blocker, 15 major, 36 nit; 47 fixed, 0 contested, 1 escalated, 5 declined

## Detailed Implementation Plan

### Files that change

| File | Change |
|---|---|
| `packages/db/src/admin-orders.ts` | edited: paged list query, items line, full contacts, card brand (details below) |
| `packages/db/src/admin-orders.test.ts` | new: database test of the list, the items line and the detail fields (details below) |
| `apps/web/src/lib/admin-orders-query.ts` | new: `parseOrdersQuery(searchParams)` (pure): `page`, `status`, `q` rules below, shared by the route and the list screen |
| `apps/web/src/lib/admin-orders-query.test.ts` | new: `parseOrdersQuery` cases and the status code mapping |
| `apps/web/src/app/(api)/api/internal/admin/orders/route.ts` | edited: `parseOrdersQuery`, then `listAdminOrders`; returns `{ timezone, orders, page, pageSize, total, pageCount }`. Drops the `from`, `to` and `paymentStatus` parameters |
| `apps/web/src/components/admin/AdminApp.tsx` | edited: `OrdersView` rewritten; `OrderDetailView` becomes `OrderDetail` (details below) |
| `apps/web/src/app/(admin)/admin.css` | edited: `.adm-orders*` list (8-column grid at ≥ 1024 px with a header row, cards below 1024 px), open-row highlight, embedded panel, `overflow-wrap: anywhere` on email |
| `apps/web/src/lib/admin-routes.test.ts` | edited: asserts `GET /api/internal/admin/orders` and `GET /api/internal/admin/orders/[id]` are `MANAGER` (regression guard; both are already declared) |
| `harolds-design-v1_1.html` | edited: Orders screen as built (table at 1280 px, card layout below 1024 px, open order), invented data; admin `<style>` block re-ported from `admin.css` |
| `docs/system-review/07-admin-orders-money.md` | edited: list, full contacts (the personal-data reversal), open in place, filters |
| `docs/system-review/checklists/00-smoke.md` | edited: S-12 refunds from the open row; new row for search, filter, page, refresh and Back |
| `docs/changes/003-admin-orders-list/build.md` | new: build note |
| `docs/handover.md`, `docs/triage.md` | edited: branch under "In progress" when cut; TR-019 state `building`, then `built (branch)` |

Migrations: none. `Order` already has `@@index([createdAt])` and `@@index([status, paidAt])`; each branch held
about 100 paid orders by November 2026.

#### `packages/db/src/admin-orders.ts`

- `AdminOrderListQuery = { page: number; status?: OrderStatus; q?: string }`; `ORDERS_PAGE_SIZE = 25`.
- `where`: no `status` → `paidAt: { not: null }`. `status` given → `status` equals it, paid or not (unpaid
  cancelled checkouts appear under "Cancelled": owner, 2026-12-10, spec Revisions). Search: the existing `OR` (order number, first name, last name, phone,
  `contains`, names and number case-insensitive) plus `customerEmail contains, insensitive`.
- `orderBy: [{ createdAt: "desc" }, { id: "desc" }]`.
- `total = await prisma.order.count({ where })`; `pageCount = Math.max(1, Math.ceil(total / 25))`;
  `page = Math.min(Math.max(1, query.page), pageCount)`; then `findMany({ where, orderBy, skip: (page - 1) * 25,
  take: 25 })`. Two sequential calls, not a batch transaction (the page must be clamped before `skip`).
- Each row selects the existing fields (id, order number, status, payment status, total, refunded, created, paid)
  plus `customerFirstName`, `customerLastName`, `customerPhone`, `customerEmail`, and `lines { quantity,
  itemName }` ordered by `createdAt` then `id`, ascending. The row returns them in full, plus `itemsLine`; the
  reserved and remaining refund amounts stay as today. No `itemCount`.
- `formatItemsLine(lines: { quantity: number; itemName: string }[]): string`: `""` for none; the first two as
  `` `${qty}× ${name}` `` joined by `", "`; then `` ` + ${n} more` `` when there are more than two. Exported.
- `getAdminOrderDetail` returns `customerPhone` and `customerEmail` in place of `customerPhoneRedacted` and
  `customerEmailRedacted`, and `cardBrand`: the `cardBrand` of the latest `PaymentAttempt` with
  `classification === "APPROVED"` (by `createdAt`), or `null`.
- The import line drops `maskName`, `redactEmail` and `redactPhone` (now unused here); they stay in
  `admin-redact.ts` for their other callers (`jobs/[id]/route.ts`). The first-line comment changes from
  "redacted contacts in lists" to "full contacts for managers (change 003)".

#### `packages/db/src/admin-orders.test.ts`

- Isolation: every fixture's last name is `TEST-<token>` and email `<token>@example.test`, with `<token>` a random
  12-character string per run; every list assertion passes `q: <token>`, so other orders in the database and in
  parallel test files never count. Fixtures use `clientIdempotencyKey` `s003-<token>-<n>` and are deleted in
  `after`. `businessDate` 2099-03-01 to 2099-03-30 and `orderSequence` from 970 000 up, so
  `@@unique([businessDate, orderSequence])` cannot clash (the pattern of `admin-reports.test.ts`).
- Fixtures: 30 paid orders with `createdAt` one minute apart (one `CANCELLED`, one `REFUNDED`, both with
  `paidAt`), one `ABANDONED` and one `AWAITING_PAYMENT` (no `paidAt`), one `CANCELLED` without `paidAt`; lines on
  some orders (0, 1, 2, 3 and 5 lines).
- Asserts: default `total` 30, page 1 has 25 newest first, includes the paid cancelled and refunded, excludes the
  three unpaid; page 2 has 5; page 99 → page 2; page 0 and -3 → page 1; `status: ABANDONED` and
  `AWAITING_PAYMENT` list only those; `status: CANCELLED` lists the paid and the unpaid cancelled order, the
  unpaid one with `paidAt` null; search by the email, part of the last name, the phone digits and the order
  number each find the order; a row has full `customerLastName`, `customerPhone`, `customerEmail`, `itemsLine`, and
  no `…Redacted` keys; `pageSize` 25, `pageCount` 2.
- `formatItemsLine`: 0 → `""`; 1 → `"1× A"`; 2 → `"1× A, 2× B"`; 3 → `"1× A, 2× B + 1 more"`; 5 →
  `"1× A, 2× B + 3 more"`.
- `getAdminOrderDetail`: full phone and email, no `…Redacted` keys; `cardBrand` from the approved attempt when a
  later declined attempt exists; `null` with no approved attempt.

#### `apps/web/src/lib/admin-orders-query.ts`

- `page`: `Number.parseInt(raw, 10)`; NaN, missing or below 1 → 1 (the server clamps the top).
- `status`: the address holds the lower-case code (`paid`, `printed`, `in_progress`, `ready`, `picked_up`,
  `cancelled`, `refunded`, `awaiting_payment`, `abandoned`); it is upper-cased, then matched against `OrderStatus`;
  anything else → none ("All paid").
- `q`: trimmed, then cut to 100 characters (longer input is truncated, not refused).
- `ORDER_STATUS_FILTERS`: `[{ value: "", label: "All paid" }, { value: "paid", label: "Paid" }, …, { value:
  "abandoned", label: "Abandoned" }]` in the spec's order; "All paid" means no `status` in the address.
- `ordersQueryToSearch({ page, status, q })`: builds the canonical address: `page` omitted when 1, `status`
  omitted when none, `q` omitted when empty.

#### `apps/web/src/components/admin/AdminApp.tsx`

- **`OrderDetail({ id, timezone, embedded, onChanged?, onBusyChange? })`** (was `OrderDetailView`):
  - `load()` returns the loaded order (a promise) as well as setting state.
  - Customer card: full name; phone as `<a href="tel:{customerPhone}">` (stored E.164, shown as stored); email as
    `<a href="mailto:…">`; an empty value shows "—" with no link.
  - Money card adds "Card {cardBrand} •••• {cardLast4}" when `cardLast4` is set; brand omitted when null; nothing
    when `cardLast4` is null (wallet payments carry the card's last four too).
  - `busy` changes call `onBusyChange?.(busy)`.
  - The confirm dialog's `onConfirm`: on success or failure alike, `const fresh = await load(); onChanged?.(fresh)`
    after the existing flash message, so an unconfirmed (400) refund also refreshes the reserved amount.
  - `embedded`: no "Order HC-…" heading block (the row shows it) and a "Close" button at the bottom, disabled while
    busy; not embedded: today's page layout.
- **`OrdersView`**, wrapped in `<Suspense fallback={<AdminTableSkeleton rows={10} cols={8} />}>` because it calls
  `useSearchParams`:
  - Reads `parseOrdersQuery(useSearchParams())`. Loads `/api/internal/admin/orders?{ordersQueryToSearch(query)}`
    with an `AbortController`; a new load aborts the previous one, so a late response is dropped.
  - If the response's `page` differs from the page that was requested, `router.replace` with the canonical address
    for the response's page. A raw `page` that is not the canonical form (`abc`, `0`, `1`) is replaced with the
    canonical address on the first load.
  - Search: a draft input, applied on submit (Enter or "Search"), which writes `?q=…` with page 1 via
    `router.replace`; the draft is re-seeded from `q` whenever the address changes (Back/Forward). "Clear search"
    removes `q`.
  - Filter `<select>` from `ORDER_STATUS_FILTERS`; change → `router.replace` with page 1. Previous/Next →
    `router.push`.
  - Count line: "{total} orders" / "1 order". Lead text from the spec. Pager hidden when `pageCount` is 1.
  - Empty states: no `q` and no `status` and `total` 0 → "No paid orders yet."; `q` set → the spec's no-match line
    and "Clear search" (also when a status is set); `status` set without `q` → "No orders with this status.".
  - Rows: `<ul className="adm-orders">` of `<li>`. Each `<li>` holds a `<div role="button" tabIndex={0}
    aria-expanded={open} aria-controls="order-panel-{id}">` row header (the cells), and, when open, a sibling
    `<div id="order-panel-{id}">` with `<OrderDetail embedded>`. Clicks and keys inside the panel never reach the
    toggle. The toggle handles click and Enter/Space only when `e.target === e.currentTarget` or the target is not
    inside an `<a>`; the phone and email links inside the header call `stopPropagation` on click and keydown.
  - A header row of column names (`aria-hidden` on cards; visible at ≥ 1024 px).
  - Order cell: `orderNumber`, or "—" for an unpaid checkout with none.
  - A row whose `paidAt` is null shows a "Not paid" chip next to its total (unpaid cancelled, awaiting payment and
    abandoned rows).
  - `openId` state: one open at a time; reset to `null` when the page, `status` or `q` changes.
  - While the open order is busy (`onBusyChange`): row toggles, Close, Previous/Next, the filter and Search are
    disabled. Browser Back cannot be blocked; the server's reservation already keeps money safe, and the refreshed
    row shows the reserved amount on return (accepted).
  - `onChanged(order)` patches the open row's `status`, `paymentStatus`, `refundedCents`, `reservedRefundCents`,
    `remainingRefundableCents`; the row stays in place until the next load.
  - Later loads keep the current rows visible (no skeleton) and show a thin "Loading…" line.
- `/admin/orders/<id>` renders `<OrderDetail id timezone embedded={false} />` (no callbacks).
- The list and detail use the session's `timezone` (`useAdminSession`), as today.

### Order of work

1. `admin-orders-query.ts` and its test (pure; nothing else changes). Checks pass.
2. `admin-orders.ts` list and items line, the route, and the list half of `admin-orders.test.ts`. The current
   `OrdersView` reads untyped rows, so typecheck will not flag it: in the same step, change `OrdersView`'s three
   cells that read `customerLastInitial`/`customerPhoneRedacted` to the new full fields so the old screen still
   renders until step 4.
3. Detail fields (`customerPhone`, `customerEmail`, `cardBrand`) together with `OrderDetail` (refactor, full
   contacts, card line, callbacks) and the detail half of the test, so the standalone page never shows
   "undefined". AC-12: `/admin/orders/<id>` shows the full phone and email, and a sandbox refund runs.
4. `OrdersView` rewrite, address state, open in place, busy lock, Suspense, CSS; registry test lines.
5. Walk in Chrome at 1280 px and 390 px (Proof).
6. Design file; module 07 review; smoke checklist; `build.md`; handover and triage.

Each step: `npx pnpm@9.15.0 typecheck`, `npx pnpm@9.15.0 lint`, `npx pnpm@9.15.0 test` (both `.env` files on
localhost).

### Risks

- **Unpaid cancelled checkouts** (`cancelUnpaidOrder`, `packages/db/src/refunds.ts:278`): excluded from "All paid",
  listed under "Cancelled" with "Not paid" (owner, 2026-12-10; was escalation E1).
- **Personal data shown more widely:** intended (owner, 2026-12-10). `adminOk` does not log response bodies; the
  log redacts the `customerPhone` and `customerEmail` field names (`packages/config/src/log.ts`). Search text in
  the address is not redacted, as the spec states.
- **Refund from the open row behaves differently from the page:** the action handlers and confirm dialog are shared
  (`OrderDetail`); embedded mode adds busy reporting, `onChanged` row patching and the Close lock. Riskiest steps:
  3–4.
- **Address loops:** the correction runs only when the response's page differs from the requested page, and stale
  responses are aborted.
- **Count query:** one `count` per page load over about 100 rows per branch.

### Proof

"Checklist" means the hands-on walk below, logged in `docs/runs/`.

| Criterion | Shown by |
|---|---|
| AC-1 | `admin-orders.test.ts` default page; checklist |
| AC-2 | Checklist: search, filter, page 2, refresh, Back |
| AC-3 | `admin-orders.test.ts` row shape; checklist |
| AC-4 | `admin-orders.test.ts` `formatItemsLine` |
| AC-5 | Checklist |
| AC-6 | Checklist: sandbox full refund from the open row; the open order shows $0.00 remaining |
| AC-7 | `admin-orders.test.ts` searches |
| AC-8 | `admin-orders.test.ts` unpaid filters |
| AC-9 | `admin-orders.test.ts` clamps; `admin-orders-query.test.ts`; checklist for the address |
| AC-10 | Checklist in Chrome at 390 px |
| AC-11 | `admin-routes.test.ts`; `curl` as staff → 403 for list and detail |
| AC-12 | Checklist: open `/admin/orders/<id>` directly |
| AC-13 | Design file compared with the built screens at 1280 px and 390 px |

Commands: `npx pnpm@9.15.0 typecheck`, `npx pnpm@9.15.0 lint`, `npx pnpm@9.15.0 test`, `node scripts/check-docs.mjs`.
Hands-on: `web-local-safe`, Chrome, `test-manager@localhost`. Place two sandbox orders (TEST names,
`@example.test`, sandbox card). At 1280 px and 390 px: list, search, filter, page, refresh, Back, open a row, full
refund from it, cancel the other. The way back is the refund itself: the order then shows Refunded. Sign out and
reopen `/admin/orders`: the sign-in page shows.

### Rejected alternatives

- **Keyset (cursor) pagination:** does not repeat rows when orders arrive, but gives no "Page X of Y" and no
  linkable page numbers, which the spec requires.
- **Detail embedded in the list response:** would load 25 full orders per page; the open order fetches
  `orders/[id]` as the order page does.
- **A second, smaller "expanded row" component:** two copies of the refund and cancel controls would drift.

## Decided while building

- **Class names:** the plan's `.adm-order*` classes clashed with two existing rules (`.adm-order` in the categories
  table and `.adm-order-row` in the item's section-order list), which turned the rows into flex boxes. The new
  list uses `.adm-orders`, `.adm-orders-head`, `.adm-orders-item` and `.adm-ol-*`.
- **Columns:** the planned widths (about 1,060 px) did not fit the admin column (about 880 px at its widest); the
  text columns use `minmax(0, …fr)` and wrap: `100px 1fr 0.9fr 112px 1.6fr 1.2fr 92px 72px`.
- **Phone card:** at 375 px the number, status badge and total did not fit on one line (the badge overlapped the
  total). The card puts number and total on the first line and the status on the second; the spec's card wording
  (number, status and total on the first line) is met at wider widths only. Recorded in the build note.
- **Card line:** NMI sandbox sales store the brand ("visa") but no last four (`Order.cardLast4` null), so a line
  shown only with a last four would never appear. The line shows whatever is known: "Card visa", "Card visa ••••
  1111" or "Card •••• 1111".
- **`.adm-cards` (TR-022):** the open order's Customer/Money/Status cards overflowed a phone, the same cause as
  TR-022 on Reports (`repeat(2, 1fr)` does not shrink). Fixed here: `repeat(2, minmax(0, 1fr))`, one column below
  600 px. This also fixes TR-022 and today's order page on a phone.
- **Design file:** the admin style block gets the new rules appended, as in change 004; it is not re-ported as a
  whole (it already differs from `admin.css`).
