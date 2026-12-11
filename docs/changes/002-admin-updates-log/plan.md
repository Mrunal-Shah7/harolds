# Plan: monthly updates log in the admin panel

**Status:** Merged (merge `45e5557`, no pull request, owner's word)
**Triage:** [TR-018](../../triage.md) · **Spec:** [spec.md](spec.md) · **Branch:** `feature/tr-018-admin-updates-log` from `master` (after changes 004 and 003 are merged, so December's notes describe what shipped)
**EGM review:** skipped (owner, 2026-12-10): owner chose to run EGM on plan 003 only

## Detailed Implementation Plan

### Files that change

| File | Change |
|---|---|
| `apps/web/src/content/updates/types.ts` | new: `UpdateTag = "New" \| "Improved" \| "Fixed"`, `UpdateArea = "Back office" \| "Website"`, `UpdateEntry = { tag; area; title; text; where?: string }`, `MonthlyUpdate = { month: string /* "YYYY-MM" */; entries: UpdateEntry[] }` |
| `apps/web/src/content/updates/2026-12.ts` | new: `export default { month: "2026-12", entries: [...] } satisfies MonthlyUpdate`: the three entries in the spec plus "Orders list" (003) and "Orders per day graph" (004), and one "Fixed" entry for the Orders tile counting paid orders only (TR-021). Final wording shown to the owner before release |
| `apps/web/src/content/updates/index.ts` | new: imports each month file by name (one line per month) into `ALL_UPDATES`, sorted newest first; exports `LATEST_UPDATE_MONTH` (or `null` when empty). Adding a month = a new month file + one import line here |
| `apps/web/src/content/updates/updates.test.ts` | new: every `.ts` file in the folder named `YYYY-MM.ts` is imported by `index.ts` (reads the folder with `fs.readdirSync`); its `month` equals its file name; no two months are the same; every entry has a non-empty title and text, a known tag and area; `isUpdateNew(latest, seen)` cases |
| `apps/web/src/lib/updates-seen.ts` | new: `isUpdateNew(latest: string \| null, seen: string \| null): boolean` (true when `latest` and (`!seen` or `latest > seen`); "YYYY-MM" compares as text) |
| `packages/db/prisma/schema.prisma` | edited: `AdminUser.updatesSeenMonth String?` with a `///` comment |
| `packages/db/prisma/migrations/20261210120000_admin_updates_seen/migration.sql` | new: `ALTER TABLE "AdminUser" ADD COLUMN "updatesSeenMonth" TEXT;` |
| `packages/db/prisma/rollbacks/20261210120000_admin_updates_seen.down.sql` | new: `ALTER TABLE "AdminUser" DROP COLUMN "updatesSeenMonth";` |
| `packages/db/src/admin-auth.ts` | edited: the resolved session carries `updatesSeenMonth`; new `markUpdatesSeen(userId, month)` that sets the column only when `month` matches `^\d{4}-\d{2}$` and is later than the stored value (one `updateMany` with the condition), exported from `index.ts` |
| `packages/db/src/admin-auth.test.ts` | edited: `markUpdatesSeen` moves forward, never backward, and refuses a malformed month |
| `apps/web/src/app/(api)/api/internal/admin/auth/session/route.ts` | edited: `user.updatesSeenMonth` in the response |
| `apps/web/src/app/(api)/api/internal/admin/updates/seen/route.ts` | new: `POST`, body `{ month }` read with `readAdminJson` (`apps/web/src/lib/admin-body.ts`), `requireAdmin`, calls `markUpdatesSeen`; answers `{ updatesSeenMonth }`. No audit row (a preference, not an action on store data) |
| `apps/web/src/lib/admin-route-registry.ts` | edited: `"POST /api/internal/admin/updates/seen": AdminRole.MANAGER` |
| `apps/web/src/lib/admin-routes.test.ts` | edited: asserts that entry |
| `apps/web/src/components/admin/AdminShell.tsx` | edited: `NAV` gains `{ href: "/admin/updates", label: "Updates", ownerOnly: false }` last; `SessionUser.updatesSeenMonth`; the context gains `markUpdatesSeen(month)` which posts and updates `user`; the Updates link shows `<span className="adm-dot" role="img" aria-label="New updates">` when `isUpdateNew(LATEST_UPDATE_MONTH, user.updatesSeenMonth)`, placed on the number so it shows below 1024 px too |
| `apps/web/src/components/admin/UpdatesView.tsx` | new: heading, lead text, one `<section>` per month (`Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" })`, e.g. "December 2026"), entries as a list with tag chip, area chip, title, text and "where"; months beyond the newest 12 inside `<details><summary>Earlier updates</summary>`; "No updates yet." when empty. On mount calls `markUpdatesSeen(LATEST_UPDATE_MONTH)` when new |
| `apps/web/src/components/admin/AdminApp.tsx` | edited: `section === "updates"` renders `<UpdatesView />` |
| `apps/web/src/app/(admin)/admin.css` | edited: `.adm-dot`, `.adm-updates*` (month sections, entry list, chips), phone wrapping |
| `harolds-design-v1_1.html` | edited: Updates screen and the nav dot (desktop and phone); admin `<style>` re-ported |
| `docs/testing.md`, `docs/system-map.md` | edited: a release line "Updates: this month's file lists what this release ships" (testing.md, new "Before a release" section; system-map.md, "How it deploys" steps). There is no separate release checklist |
| `docs/system-review/09-platform.md` | edited with the build: Updates page, the column, the route |

Migrations: `20261210120000_admin_updates_seen` (additive, nullable; down script provided). Production: applied by
each branch's normal `db:migrate:deploy` at release, on the owner's go-ahead.

### Order of work

1. `types.ts`, `updates-seen.ts`, `2026-12.ts`, `index.ts`, `updates.test.ts`. Web tests and typecheck pass.
2. Migration, schema, `db:generate`, `db:migrate` on the local database (check both `.env` files name localhost
   first); `markUpdatesSeen` and its test.
3. Session field, the `seen` route, the registry entry and its test.
4. Nav entry and dot in `AdminShell`; `UpdatesView`; the section switch; CSS.
5. Walk in Chrome at 1280 px and 390 px as manager and owner (Proof).
6. Design file; module 09 review; release line in `testing.md` and `system-map.md`; build note. Show the December
   wording to the owner.

### Risks

- **The migration on three live databases:** additive and nullable, so old code keeps working if a branch runs the
  new migration before its new code; the down script drops only the new column. Riskiest step: 2.
- **A month file not imported by `index.ts`:** the test fails, so it cannot ship silently.
- **The dot never clears** if the POST fails: the view still shows; the dot clears on the next successful visit.
  The failure is shown as a flash message.
- **Wording mistakes reach all three branches:** the owner sees each month's text before the release.

### Proof

| Criterion | Shown by |
|---|---|
| AC-1 | Checklist as manager and owner, 1280 px and 390 px |
| AC-2 | `updates.test.ts` `isUpdateNew`; checklist (fresh account) |
| AC-3 | Checklist |
| AC-4 | Checklist: same account in a second Chrome profile |
| AC-5 | `updates.test.ts` `isUpdateNew("2027-01", "2026-12")` |
| AC-6 | `updates.test.ts` (folder vs index, duplicate month) |
| AC-7 | Checklist: signed out, open `/admin/updates` |
| AC-8 | Checklist in Chrome at 390 px |
| AC-9 | Design file opened and compared |

Commands: `typecheck`, `lint`, `test` (local database), `db:migrate` locally only. Hands-on: `web-local-safe`,
Chrome, `test-manager@localhost` then `test-owner@localhost`: see the dot, open Updates, dot gone, reload, still
gone; the way back: set `updatesSeenMonth` back to NULL for the test manager in the local database and see the dot
return; sign out.

### Rejected alternatives

- **Markdown files read from disk at run time:** the standalone build would have to copy the folder and parse
  Markdown; typed `.ts` files are checked by the type checker and bundled.
- **Seen state in `localStorage`:** the owner chose per account.
- **A separate `AdminUpdateSeen` table:** one nullable column holds the only value needed.

## Decided while building

- **Migration name:** `20261211120000_admin_updates_seen` (the plan said `20261210…`; built a day later).
- **Empty months:** `index.ts` exports `ALL_UPDATES` (every file, for the tests) and `SHOWN_UPDATES` (months with
  entries); the dot and the page use the shown ones, so a month file with no entries neither shows nor lights the dot.
- **December's notes** list eight entries: the three in the spec, the orders list (003), the graph (004), this
  page, and two fixes (the Orders count, TR-021; tiles on a phone, TR-022). Final wording to be read by the owner
  before release.
- **Generating the Prisma client** failed while the dev server held the engine file (Windows `EPERM`); stopping the
  server first fixed it. Noted in the build note.
- **Design file:** the Updates screen, the menu entry with its dot ("11", owner numbering) and the CSS were added; the
  admin style block was not re-ported as a whole, as in changes 003 and 004.
