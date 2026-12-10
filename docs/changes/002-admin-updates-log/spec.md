# Spec: monthly updates log in the admin panel

**Status:** Accepted (owner, 2026-12-10)
**Triage:** [TR-018](../../triage.md) · **Intent:** [intent.md](intent.md) · **Written:** 2026-12-10
**Modules:** [09 Platform](../../system-review/09-platform.md)
**EGM review:** skipped (owner, 2026-12-10): owner chose to run EGM on spec 003 only

## Summary

The admin panel gets an "Updates" page that lists, month by month, what was shipped to the web app, in plain
language for store managers. The notes are part of the codebase, one file per month, so every branch shows the
same notes after its next deploy. A "New" mark on the menu entry tells each admin when a month's notes are new to
them.

## What will change

- **Admin menu:** a new last entry, "Updates" (`/admin/updates`), for every admin role that can sign in to the
  admin panel (manager and owner). It takes the next number in the rail: "09 Updates" for managers (who do not
  see Staff and SEO), "11 Updates" for owners. Below 1024 px wide, where the rail shows numbers only, it shows
  just the number.
- **"New" mark:** a small red dot with the accessible label "New updates" on the menu entry, shown when the
  newest month in the log is later than the newest month this admin has already opened. Opening the page clears
  it. It never shows when the log is empty.
- **Updates page:**
  - Heading "Updates"; lead text "What changed in the back office and the website, newest first. Every Harold's
    branch gets the same updates."
  - One section per month, newest first, headed with the month and year ("December 2026").
  - In each month, a list of entries. Each entry has a short title (one line), one or two sentences saying what
    it means for the store, a tag ("New", "Improved" or "Fixed") and where it shows: "Back office" or "Website"
  (what guests see). Optional: where to find it ("Admin → Store").
  - The newest month opens expanded; older months are listed below it, each also expanded (the log is short at
    first; see "Rules and edge cases").
  - With no notes at all: "No updates yet."
- **Notes in the codebase:** each month is its own new file, named by its month (for example `2026-12`). A new
  month is a new file; earlier months' files are never edited to add a new month. A check (test) fails the build
  if two files claim the same month or a file is malformed, so a mistake cannot reach a branch silently.
- **First month:** December 2026, with these entries (wording to be agreed with the owner before release):
  - New · Back office · "Choose the order of customization sections" · "On an item's page, tick the sections it offers and use
    the arrows to set the order customers see them in." · Admin → Menu → an item
  - New · Back office · "Delivery button per branch" · "Set your branch's delivery link (for example DoorDash), or hide the
    'Order delivery' button on the home page." · Admin → Store
  - Improved · Back office · "Reports use your store's day" · "Report dates now follow the store's timezone, so 'today' is
    today where the store is." · Admin → Reports
  - Plus one entry for each of changes 003 (orders list) and 004 (orders graph) when they ship this month.

## What will not change

- **No editing in the admin panel:** nobody types notes on the site; they ship with the code (owner, 2026-12-10).
- **No email or push:** nothing leaves the site.
- **Kitchen display and storefront:** unchanged; guests and kitchen staff never see the log.
- **Other admin screens and their numbering:** the existing entries keep their numbers.

## Rules and edge cases

- **Who sees it:** anyone signed in to the admin panel. The page needs no role above what the admin panel already
  requires.
- **Signed out:** `/admin/updates` sends the visitor to sign-in, like every admin page.
- **"Seen":** remembered per admin account, so it holds across phone and computer (see Question 1 for the
  alternative). A new admin account sees the dot until it first opens the page.
- **A month with no entries:** not shown.
- **Long titles or text:** wrap; no truncation. Accented and other non-English characters display as written.
- **Order within a month:** as written in that month's file (the writer puts the most important first).
- **A deploy that adds a month:** the dot appears for every admin on that branch on their next page load.
- **Branches deployed at different times:** each branch shows the notes its own deployed code carries; a branch
  not yet deployed does not show the newest month.
- **Growth:** at 12 months or more, months older than the latest 12 collapse under "Earlier updates" (closed by
  default) to keep the page short on a phone.

## Alternatives considered

- **Notes typed by the owner in the admin panel:** each branch has its own database, so the same notes would have
  to be typed three times and could drift; rejected by the owner.
- **One shared file for all months:** one careless edit could remove past months; the owner asked for one file per
  month.
- **"Seen" kept in the browser only:** no database change, but the dot would show again on every new device and
  after clearing the browser. See Question 1.
- **A monthly email to every admin:** reaches people who do not open the admin panel, but sends real email from
  three branches and needs addresses kept current; the owner chose the menu mark only.

## Risks and limits

- **Notes that promise more than shipped:** the notes are written at release time from what was merged; an entry
  for unmerged work must not be added. The release checklist gains a line "Updates: this month's file lists what
  this release ships".
- **Wording that exposes internals:** entries are written for store managers; no file names, ticket IDs, customer
  data or security details.
- **A migration on three live databases** (only if Question 1 is answered "per account"): one new nullable column
  on admin accounts, additive, with a down script. Applied with each branch's normal deploy.

## Acceptance criteria

| ID | When | Then | Checked by |
|---|---|---|---|
| AC-1 | A manager, then an owner, signs in | The last entry is "09 Updates" for the manager and "11 Updates" for the owner (numbers only below 1024 px) and links to `/admin/updates` | Checklist row, desktop and 390 px |
| AC-2 | The manager has never opened Updates and the log has December 2026 | The entry shows the "New updates" dot | Checklist row; unit test of the "is new" rule |
| AC-3 | The manager opens `/admin/updates` | December 2026 is shown with its entries, each with title, text and tag; the dot is gone | Checklist row |
| AC-4 | The same manager signs in on another device | No dot (per-account answer) | Checklist row |
| AC-5 | A file for a later month is added and deployed | The dot appears again for every admin until each opens the page | Unit test of the "is new" rule |
| AC-6 | Two month files claim the same month, or one is malformed | The test suite fails | Unit test |
| AC-7 | A signed-out visitor opens `/admin/updates` | They land on `/admin/signin` | Checklist row |
| AC-8 | The page is opened at 390 px wide | No horizontal scrolling; titles and text wrap | Checklist row in Chrome |
| AC-9 | Any UI change | `harolds-design-v1_1.html` shows the Updates page and the dot | Review of the design file |

## Concerns

- The design file `harolds-design-v1_1.html` must gain the Updates screen and the menu dot in the same change
  (project rule: the design file mirrors the UI).

## Questions for the owner

1. Should "seen" be remembered per admin account (works across devices; one small database change on each
   branch) or per browser (no database change; the dot comes back on a new phone)? Recommended: per account.
   **Answer (owner, 2026-12-10):** per admin account.
2. Are the December 2026 entries above right, and should the page also mention website (storefront) changes
   guests see, or only back-office ones? Recommended: both, since managers get asked about the website.
   **Answer (owner, 2026-12-10):** both, each entry labelled "Back office" or "Website". The December entries
   stand as drafted; final wording is shown to the owner before release.

## Revisions

None.
