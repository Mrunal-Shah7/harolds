# Spec: every paid order on one paginated admin list, expandable in place

**Status:** Accepted (owner, 2026-12-10)
**Triage:** [TR-019](../../triage.md) · **Intent:** [intent.md](intent.md) · **Written:** 2026-12-10
**Modules:** [07 Admin: orders and money](../../system-review/07-admin-orders-money.md)
**EGM review:** spec 2026-12-10: 0 blocker, 11 major, 14 nit; 23 fixed, 3 contested, 1 escalated, 4 declined

## Summary

`/admin/orders` lists every paid order of the branch, all dates, newest first, 25 to a page. Each row shows the
order number, when it was placed, the customer's full name, phone and email, the items, the status and the total.
Opening an order (tap or click) shows it in place with everything the order page shows today, including refund,
cancel, reprint and status correction.

## What will change

- **Which orders:** by default, every order of this branch that has been paid (it has a payment time), whatever
  its status now: paid, printed, in progress, ready, picked up, cancelled or refunded. All dates, not just today.
  Each branch has its own database, so a manager sees only their own branch's orders.
- **Order:** newest first by the time the order was placed, with a fixed tie-break so the order never shuffles
  between loads.
- **Pages:** 25 orders a page. Under the list: "Previous", "Page 2 of 13", "Next". "Previous" is disabled on page
  1, "Next" on the last page. No pager when everything fits on one page.
- **The address holds the list:** page, status filter and search text are kept in the address
  (`/admin/orders?page=2&status=refunded&q=smith`), so Back, Forward and a refresh return to exactly the same list.
- **Count:** above the list, "312 orders" ("1 order" for one), matching the current search and filter.
- **Lead text:** "Every paid order, newest first. Open an order to see its details and actions." The old text
  ("Today in … Phones are redacted here.") is removed.
- **Columns on wide screens (1024 px and up):** Order (number, e.g. "HC-104"), Placed (store date and time with the
  year, in the format the admin uses today, e.g. "Wed Dec 10, 2026 1:23 PM CST"), Customer (full first and last
  name), Phone (in full, as a tap-to-call link), Email (in full, as a mail link), Items, Status, Total (dollars and
  cents).
- **Items cell:** the first two items as "quantity× name", then "+ n more" for the rest, e.g. "2× 2 PC Whole
  Dinner, 1× Large Fries + 3 more". Names are as stored on the order (so renamed or deleted menu items still
  read correctly). Options are not shown in the row.
- **On phones and tablets (below 1024 px):** each order is a card instead of a table row: first line order number,
  status and total; second line the name and placed time; then phone and email (tap to call or write), then the
  items line. No sideways scrolling.
- **Open in place:** tapping or clicking a row or card (anywhere except the phone and email links) opens the full
  order directly below it, and the row is highlighted as open; tapping it again, or "Close" at the bottom of the
  open order, closes it. One order is open at a time; opening another closes the first. The open order is the same
  order view as `/admin/orders/<id>`: customer (full name, phone, email, notes), money (subtotal, tax, tip, total,
  refunded, remaining, card brand and last four), status and times, items with their options and notes, payment
  attempts, print jobs, notification jobs, refunds, status history, and the actions Full refund, Partial refund,
  Cancel, Reprint receipt and Correct status, with the same confirmations and messages as today.
- **While an action runs** (for example a refund waiting on the gateway), the open order cannot be closed or
  replaced, so its result, including "refund not confirmed yet, do not refund the same amount again", is seen.
- **After an action,** the open order and its row update with the new status and amounts, without leaving the page.
  The row stays where it is until the next page load, even if it no longer matches the status filter.
- **Search:** the same box, matching part of the order number, first or last name, phone or **email**, ignoring
  capitals, as names match today. A new search goes back to page 1.
- **Status filter,** with on-screen labels: "All paid" (the default: every paid order, as above), "Paid",
  "Printed", "In progress", "Ready", "Picked up", "Cancelled", "Refunded", and the unpaid checkouts "Awaiting
  payment" and "Abandoned" (unpaid checkouts end in one of these two; cancelled and refunded orders are always
  paid ones). A status shows the orders now in that status; unpaid checkouts show and open the same way, with no
  refund to make. Changing the filter goes back to page 1.
- **Contact details in the API:** the admin orders list and the admin order detail now return the customer's full
  phone, email and last name. Both already require a manager or owner.

## What will not change

- **Who can open Orders:** managers and owners only; staff accounts still cannot reach the list or the detail.
- **Other screens stay masked:** the dashboard, the kitchen display and the jobs screen keep showing customer details
  as they do today.
- **Refund, cancel, reprint and status correction:** same rules, amounts, confirmations and gateway calls; only
  where the buttons appear.
- **`/admin/orders/<id>`:** keeps its route and layout, so bookmarks and shared links work, and now shows the full
  phone and email like the list (owner, 2026-12-10).
- **Payment identifiers:** gateway transaction, payment and refund ids stay masked, as today
  (`redactPaymentId` in `packages/db/src/admin-orders.ts`).
- **The kitchen display, receipts and reports:** unchanged.
- **Logs:** phone and email in response fields stay redacted in server logs (field-name redaction). Search text in
  the address is not redacted, as names and phone numbers typed into search are not today.
- **`docs/reference/SECURITY.md`:** not edited (reference docs are not the source of truth); module 07's review is
  updated with the build.

## Rules and edge cases

- **No orders yet:** "No paid orders yet." and no pager.
- **Nothing matches:** `No orders match "smith".` and a "Clear search" button; for a filter with no orders,
  "No orders with this status."
- **Odd page numbers:** a page past the end shows the last page; zero, a negative number or text shows page 1; the
  address is corrected either way.
- **New orders while paging:** the list does not move by itself. If new orders are paid before "Next" is pressed,
  the last rows of the current page show again at the top of the next page; no order is skipped.
- **Long or accented names and emails:** shown as stored; long emails wrap rather than widen the table.
- **An order with no email or phone:** "—".
- **Two managers refunding the same order at once:** unchanged server rules apply (the amount is reserved first);
  if the second refund is more than what remains, the second manager sees today's message about the remaining
  amount.
- **Signed out mid-session:** any request answers 401 and the admin is sent to sign-in, as today.
- **Existing data:** no data changes; all existing paid orders appear.
- **Scale:** about 100 paid orders per branch by November 2026; a page loads 25 orders and their items.

## Alternatives considered

- **Keep masking phone and email:** the owner wants managers to call or email customers from the list (owner,
  2026-12-10, [intent](intent.md)).
- **Masked contacts in the rows, full ones when the order is opened:** keeps one-tap call and email and stops the
  list from showing every customer's contacts at once. Offered after the EGM review; the owner kept full contacts
  in every row (Question 4).
- **Infinite scroll instead of pages:** harder to come back to the same place and to tell how many orders there
  are; the owner asked for pagination.
- **Open the order on its own page (today's behaviour):** loses the place in the list; the owner asked for opening
  in place.
- **Read-only open order with a link for actions:** one more step for a refund; the owner chose actions in the row.

## Risks and limits

- **Managers and owners see full contact details for every past order,** and can page through all of them; views
  are not logged (owner, 2026-12-10). A stolen manager login exposes the branch's customer contacts. Limited to
  signed-in managers and owners. Accepted by the owner with this risk described (2026-12-10, Question 4).
- **A manager's screen seen by customers in the store:** full contact details on show. Accepted (owner,
  2026-12-10).
- **Refund by mistake from the list:** the actions stay behind the same confirmation dialogs, and only the open
  order shows them.

## Acceptance criteria

| ID | When | Then | Checked by |
|---|---|---|---|
| AC-1 | A manager opens `/admin/orders` with 30 paid orders over several days (one cancelled, one refunded) and 2 unpaid checkouts | "30 orders"; page 1 shows the 25 newest, newest first, including the cancelled and refunded ones; unpaid checkouts are not listed | Unit test of the list query; checklist row |
| AC-2 | They search "smith", choose "Refunded", go to page 2, then refresh and press Back | The same search, filter and page come back each time; the address holds `page`, `status` and `q` | Checklist row |
| AC-3 | A row is shown | It has order number, placed time with year in the store's zone, full name, full phone, full email, items line, status and total | Unit test of the API shape; checklist row |
| AC-4 | An order has the items A, B, C, D, E | The row reads "A, B + 3 more" (with quantities) | Unit test of the items line |
| AC-5 | They tap a row, then another | The first closes and the second opens below its row with all sections and actions; tapping it again closes it | Checklist row |
| AC-6 | They make a full refund (sandbox) in the open order | It confirms first; while it runs the order cannot be closed; afterwards the open order and its row show Refunded and $0.00 remaining; the page is kept | Checklist row |
| AC-7 | They search by an email, then by part of a name, a phone and an order number | Each returns the matching orders, on page 1 | Unit test; checklist row |
| AC-8 | They choose "Abandoned", then "Awaiting payment" | Only those unpaid checkouts are listed | Unit test |
| AC-9 | They open `?page=99`, `?page=0` and `?page=abc` | The last page, page 1 and page 1, with the address corrected | Checklist row |
| AC-10 | The page is opened at 390 px | Orders are cards, no sideways scrolling, phone and email are tappable and do not open the order | Checklist row in Chrome |
| AC-11 | A staff account calls the list API and the detail API | 403 for both, as today | Route-registry test |
| AC-12 | `/admin/orders/<id>` is opened directly | The full order page shows, with full phone and email | Checklist row |
| AC-13 | The change is built | `harolds-design-v1_1.html` shows the new list, a card on phone and an open order | Review of the design file |

## Concerns

- **Personal data rule:** module 07 records the list as showing redacted contact details (Sprint 8). This spec
  reverses that for managers and owners, on the owner's decision (2026-12-10). Module 07's review is updated with
  the build.
- The EGM review (`egm/spec/`, not committed) escalated one point to the owner: Question 4, answered.

## Questions for the owner

1. Keep `/admin/orders/<id>` as its own page, or send it to the list with that order open? Recommended: keep it,
   so old links keep working.
   **Answer (owner, 2026-12-10):** keep it as its own page.
2. Should search also match email? Recommended: yes.
   **Answer (owner, 2026-12-10):** yes.
3. Should opening an order be written to the audit log? Recommended: no for now; actions are already logged.
   **Answer (owner, 2026-12-10):** no; views are not logged.
4. (EGM escalation) With full phone and email in every row, anyone with a manager login can page through every
   customer's contacts, and nothing records who looked; Question 3 was answered about opening an order, which no
   longer reveals anything new. Keep full contacts in every row, or show them masked in the rows (still one-tap
   call and email) and in full only in the open order? Recommended: masked in the rows, full when opened.
   **Answer (owner, 2026-12-10):** full contacts in every row, knowing the bulk-viewing risk.

## Revisions

- 2026-12-10 (owner, from the plan's EGM review): cancelled and refunded orders are not always paid ones. An
  admin Cancel on an unpaid checkout sets it to Cancelled without a payment. "All paid" leaves those out;
  "Cancelled" lists them with the paid cancellations, and any row without a payment shows "Not paid" next to
  its total.
- 2026-12-11 (owner, from the build): on phones the card shows the order number and total on its first line and
  the status on the second, because the three do not fit on one line at 375 px.
