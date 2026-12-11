# Build note: monthly updates log in the admin panel (TR-018)

Branch `feature/tr-018-admin-updates-log`, from `master` (`f1f9d4d`). Built 2026-12-11. Merged into `master` locally
without a pull request, on the owner's word (merge `45e5557`).

## Problem

Managers and owners of the three branches were never told what changed in the web app ([spec](spec.md)).

## Cause

A feature: there was no place for release notes in the admin panel.

## Change

- **Notes in code (`apps/web/src/content/updates/`):** `types.ts`; `2026-12.ts` (December 2026, eight entries);
  `index.ts` (`ALL_UPDATES`, `SHOWN_UPDATES`, `LATEST_UPDATE_MONTH`); `updates.test.ts` (every month file imported,
  named by its month, unique, well-formed). One file per month, so editing one month never touches another.
- **Database (`packages/db`):** `AdminUser.updatesSeenMonth` (nullable text); migration
  `20261211120000_admin_updates_seen` and its down script; `markUpdatesSeen(userId, month)` (forward only, refuses a
  malformed month) and its test; the resolved admin session carries `updatesSeenMonth`.
- **Web (`apps/web`):**
  - `src/lib/updates-seen.ts`: `isUpdateNew(latest, seen)`.
  - `src/app/(api)/api/internal/admin/updates/seen/route.ts` (new, POST, MANAGER) and its registry entry and test;
    the session route returns `updatesSeenMonth`.
  - `src/components/admin/AdminShell.tsx`: "Updates" as the last menu entry, the "New updates" dot on its number,
    `markUpdatesSeen` in the session context.
  - `src/components/admin/UpdatesView.tsx` (new) and its section in `AdminApp.tsx`; `.adm-dot` and `.adm-updates*`
    in `admin.css`.
- **Design file:** the Updates screen with December's real entries, the menu entry and dot, and the CSS.
- **Docs:** [module 09](../../system-review/09-platform.md), [system map](../../system-map.md) (migrations, "Before
  a release"), [testing](../../testing.md) ("Before a release"), [smoke checklist](../../system-review/checklists/00-smoke.md)
  S-20, [plan](plan.md) "Decided while building".

## How it was checked

- **Commands (2026-12-11, local database; migration applied with `db:migrate:deploy`):** `npx pnpm@9.15.0
  typecheck` exit 0; `npx pnpm@9.15.0 lint` exit 0, 10 warnings, none in changed files; `npx pnpm@9.15.0 test` exit 0:
  695 tests, 0 failed (db 165, web 272); `npx pnpm@9.15.0 build` "Compiled successfully"; `npx pnpm@9.15.0
  openapi:validate` passes. `node scripts/check-docs.mjs`: `docs: no findings`.
- **Hands-on** (`web-local-safe`, email and Sentry off):
  - **Manager, Chrome at desktop width:** last entry "09 Updates" with a red dot labelled "New updates"; opening it
    showed "December 2026" with 8 entries (tag, area, title, text, where); the dot was gone and stayed gone after a
    reload.
  - **Same manager, built-in browser (a second browser) at 375 px:** no dot (seen per account); the rail showed
    "09".
  - **Owner, 375 px:** "11" with the dot, all 11 numbers fit the rail; the page had no sideways scroll; opening it
    cleared the dot.
  - **The way back:** setting the test manager's `updatesSeenMonth` back to NULL in the local database brought the
    dot back; signed out, `/admin/updates` showed sign-in.
  - **Awkward data:** `POST …/updates/seen` with `"Dec 2026"` → 400 "Month must look like 2026-12."; an older month
    after a newer one leaves the newer one (unit test).
- **Run log:** none separate; this note is the record.
- **Test data:** the test manager's and owner's `updatesSeenMonth` are set locally; the 34 `walk004-` TEST orders
  from the earlier walks were deleted (count checked: 0) and the temporary script removed.

## Found while building

- `prisma generate` fails on Windows while the dev server runs (it holds the engine file): stop the server first.
- The first page served right after the server started answered 500 once while it compiled; not in the server log
  and not seen again.

## Not checked

- The December wording with the owner (to do before release).
- A real phone and Safari; the rail at other phone heights (on a short screen an owner's "11" could fall below the
  fold, where the dot would not be seen without scrolling the rail).
- Applying the migration to the three production databases: that happens at release, on the owner's go-ahead.

## Way back

Revert the merge, and on each database run `packages/db/prisma/rollbacks/20261211120000_admin_updates_seen.down.sql`
(drops only the new column). Old code ignores the column, so the code can be reverted without the down script.
