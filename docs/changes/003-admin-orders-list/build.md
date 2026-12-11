# Build note: every paid order on one paginated admin list, expandable in place (TR-019)

Branch `feature/tr-019-admin-orders-list`, from `master` (`d682b2f`). Built 2026-12-11. Merged into `master` locally
without a pull request, on the owner's word (merge `f1f9d4d`).

## Problem

The admin Orders page showed only today's orders, stopped at 200 rows with no paging, masked the customer's
contacts, and opened each order on a separate page ([spec](spec.md)).

## Cause

A feature, not a bug: the list query was a one-day window with `take: 200`, and the list and detail returned
redacted contacts by design (Sprint 8).

## Change

- **Database (`packages/db`):**
  - `src/admin-orders.ts`: `listAdminOrders({ page, status?, q? })`: every paid order by default, a status means
    every order now in it; search adds email; newest first with an `id` tie-break; count, then the clamped page of
    25; rows carry full name, phone, email and `itemsLine`. New `formatItemsLine`, `ORDERS_PAGE_SIZE`.
    `getAdminOrderDetail` returns `customerPhone`, `customerEmail` and `cardBrand` (latest approved attempt).
    Unused redaction imports removed; `redactPaymentId` stays.
  - `src/admin-orders.test.ts` (new): 8 tests (list, clamps, filters including unpaid cancelled, searches, row
    shape, items line, detail fields, card brand).
  - `src/index.ts`: exports the two new names.
- **Web (`apps/web`):**
  - `src/lib/admin-orders-query.ts` (new) and its test (6 tests): the address's `page`, `status`, `q`, the filter
    labels, the canonical address.
  - `src/app/(api)/api/internal/admin/orders/route.ts`: parses the address, returns the page object; drops `from`,
    `to` and `paymentStatus`.
  - `src/components/admin/AdminApp.tsx`: `OrdersView` rewritten (address-driven, search, filter, count, list,
    cards, open in place, busy lock, pager, Suspense); `OrderDetailView` became `OrderDetail` (full contacts as
    links, card line, reload and `onChanged` after every action, embedded mode with Close).
  - `src/app/(admin)/admin.css`: the list's rules (`.adm-orders*`, `.adm-ol-*`); `.adm-cards` columns may shrink
    and stack below 600 px (TR-022).
  - `src/lib/admin-routes.test.ts`: list and detail stay MANAGER.
- **Design file:** Orders screen redrawn (table, an open order, pager; invented data), the order screen's contacts
  in full, the list's CSS and the `.adm-cards` fix appended to the admin style block.
- **Docs:** [module 07](../../system-review/07-admin-orders-money.md) (Orders, personal data, open in place),
  [smoke checklist](../../system-review/checklists/00-smoke.md) S-12 and new S-19, [plan](plan.md) "Decided while
  building", triage TR-019 and TR-022.

## How it was checked

- **Commands (2026-12-11, local database):** `npx pnpm@9.15.0 typecheck` exit 0; `npx pnpm@9.15.0 lint` exit 0, 12
  warnings, none in changed files (one is the temporary walk script, not committed); `npx pnpm@9.15.0 test` exit 0:
  685 tests, 0 failed (db 164, web 263); `npx pnpm@9.15.0 build` "Compiled successfully" (the Suspense boundary
  builds). The two detail tests failed before the detail change (`actual: undefined, expected: '+1708…'`) and pass
  after it. `node scripts/check-docs.mjs`: `docs: no findings`.
- **Hands-on** (`web-local-safe`, email and Sentry off; `test-manager@localhost`; the 34 TEST orders from change 004
  plus one sandbox order placed for this walk):
  - **Desktop, Chrome (1536 px):** 36 orders, 25 newest first, "Page 1 of 2"; Next → `?page=2` (10 rows, oldest
    last); refresh and Back kept it; `?page=99` → `?page=2`; `?page=abc&q=%20walk13@EXAMPLE.test%20` → `?q=…`, one
    match, search box filled, "Clear search" shown; "Abandoned" → 1 order, "Not paid". A row opened in place with all
    ten sections and the actions; a click inside it did not close it; opening another closed the first; Close
    closed it; Enter on a focused row opened it; Space on its phone link did not toggle it.
  - **Refund from the list:** a sandbox order (TEST Refund003, `refund003@example.test`, NMI sandbox card, $44.06)
    opened in place; Full refund asked to confirm; while the gateway answered, the row, Close, pager, filter and
    Search were disabled; afterwards the row read REFUNDED and the open order "Refunded $44.06 · remaining $0.00",
    on the same page. `/admin/orders/<id>` showed "Order HC-001", REFUNDED and the full phone and email.
  - **Phone (375 px, built-in browser emulation):** cards with no sideways scroll; an opened order's cards stacked
    and its tables scrolled inside their own box. Found and fixed during the walk: clashing class names, columns
    too wide, the badge overlapping the total, the detail cards overflowing ("Decided while building").
  - **The way back:** the refund itself (order Refunded); signing out then opening `/admin/orders` showed sign-in;
    signed-out API calls to the list and detail answered 401.
  - **Awkward data:** an unpaid checkout with no order number ("—", "Not paid"); an order with no items ("—"); a
    long email wraps; the search text padded with spaces and in capitals.
- **Run log:** none separate; this note is the record.
- **Test data:** the sandbox order (TEST Refund003, refunded) stays in the local database (orders cannot be deleted
  through the product). The 34 `walk004-` TEST orders are removed after change 002's walk with
  `packages/db/src/.walk-fixtures.ts clean`.

## Found while building

- **TR-022** (Reports tiles wider than a phone) has the same cause as the open order's overflow; fixed here and
  closed.
- A click on the email cell's link (by mistake, during the walk) opened the computer's mail program with a blank
  draft to the test address; nothing was sent. The link is meant to do that on a phone.
- The owner's Chrome again autofilled its saved back-office email and password on the local sign-in page; they
  were cleared before signing in.

## Not checked

- A staff account calling the list or detail: staff cannot get an admin session, so this is covered by the route
  registry (`admin-routes.test.ts`) and the 401 checks, not by a real staff request.
- Partial refund (it uses a browser prompt, which the browser tool cannot answer), cancel and status correction from
  the open row; they run the same handlers as the order page.
- Safari and a real phone; only Chromium emulation at 375 px. The `tel:` and `mailto:` links on a real phone.
- Two managers refunding at once (server rules unchanged).
- How the list feels with production volumes (about 100 paid orders per branch, so 4–5 pages).

## Way back

Revert the merge. No migration and no data change. The list returns to today-only with masked contacts.
