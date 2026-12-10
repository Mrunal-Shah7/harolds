# Intent: monthly updates log in the admin panel

**Status:** Accepted (owner, 2026-12-10)
**Triage:** [TR-018](../../triage.md) · **Raised by:** Owner · **Written:** 2026-12-10 by Claude, with the owner
**From:** none
**Build order:** none

## Problem

The web app changes every month (new admin screens, new settings, fixes), but the managers and owners of the three
branches (Burnham, Zion, Hillside) are never told. They find changes by stumbling on them, or not at all, and
nobody can look up what changed and when.

## Proposed outcome

- A page in the admin panel, "Updates", lists what was shipped to the web app, grouped by month, newest month
  first, written in plain language for store staff.
- The same notes appear on all three branches' admin panels after each branch's next deploy; nobody has to type
  them three times.
- When a new month's notes arrive, the "Updates" entry in the admin menu carries a "New" mark until that admin
  opens the page. Nothing is sent outside the site.
- The log starts with December 2026.

## Affected users and systems

- **Users:** managers and owners of every branch, in the admin panel (on phones as well as computers).
- **Modules:** [09 Platform](../../system-review/09-platform.md) (admin shell and navigation).
- **Outside systems:** none. No email, no push notifications.

## Constraints

- The notes are written in the codebase with each release (owner, 2026-12-10), not typed in the admin panel.
- Each month's notes live in their own new file, so editing or removing one month cannot accidentally delete
  another (owner, 2026-12-10).
- Must work at phone width; the admin panel is mostly opened on phones.
- No new personal data is stored about admins beyond what is needed to know whether they have seen the latest
  notes.

## Open questions

1. Whether "seen" is remembered per admin account (works across devices) or per browser (simpler, resets on a new
   phone). Answered in the spec.
2. Whether kitchen staff (who never open the admin panel) need anything. Assumed not.

## Revisions

None.
