# Intent: every order on one paginated admin list, expandable in place

**Status:** Accepted (owner, 2026-12-10)
**Triage:** [TR-019](../../triage.md) · **Raised by:** Owner · **Written:** 2026-12-10 by Claude, with the owner
**From:** none
**Build order:** none

## Problem

The admin Orders page shows only today's orders by default, stops at 200 rows with no way to page further, and
shows just the customer's first name, last initial and a masked phone. To see what was ordered, the email or the
full phone, a manager must open each order on a separate page and come back. Finding an older order, or calling a
customer back, takes several steps on a phone.

## Proposed outcome

- The Orders page lists every paid order (new, printed, in progress, ready, picked up, cancelled, refunded) from
  the beginning, newest first, 25 per page, with Previous and Next and the page count.
- Each row shows the order number, the customer's full name, phone and email, the items ordered and the order
  total.
- Tapping a row expands it in place to the full order: everything the separate order page shows today, including
  refund, cancel, reprint and status correction. Tapping again collapses it.
- Search and the status filter stay. Unpaid or failed checkouts are hidden by default and reachable through the
  status filter.

## Affected users and systems

- **Users:** managers and owners of each branch, in the admin panel, mostly on phones.
- **Modules:** [07 Admin: orders and money](../../system-review/07-admin-orders-money.md).
- **Outside systems:** NMI (refunds and cancels from the expanded row reach the real gateway, as today).

## Constraints

- **Personal data:** customers' full phone and email become visible to every manager and owner (owner,
  2026-12-10). Today they are masked on purpose (Sprint 8). Staff accounts still cannot open Orders.
- Money behaviour (refund, cancel, amounts) must not change; only where the controls appear.
- Must work at phone width: a wide table of seven columns needs a phone layout.
- Existing links to a single order (from the dashboard, alert emails) must keep working.

## Open questions

1. Whether the separate order page stays reachable by link (for alert emails and the dashboard) or redirects to
   the list with that order expanded. Answered in the spec.
2. How a long item list is shown in a row on a phone (first few items and "+ n more", or a count). Answered in the
   spec.
3. Whether searching should also match email. Answered in the spec.

## Revisions

None.
