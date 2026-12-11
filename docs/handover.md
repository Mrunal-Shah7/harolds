# Handover

_Where the work stopped and how to pick it up. Newest first; the next session reads "In progress" and the top
entry before anything else. This file keeps the latest five entries; older ones are in
[handover-archive.md](handover-archive.md)._

## In progress

_One line per open branch: `` `branch` `` (TR-nnn, change NNN): what is left. Added when the branch is cut,
removed after it merges._

- `feature/tr-018-admin-updates-log` (TR-018, change 002): building.

(`chore/tr-001-setup-cycle`, the superseded 2026-11-19 setup, is left unmerged.)

## 2026-12-11 - admin updates log, orders list, orders graph (TR-018 to TR-022, changes 002-004)

- **Done:** three full-path changes from intent to build, each walked in Chrome (desktop) and at 375 px.
  [004](changes/004-reports-orders-graph/build.md) (7-day graph; Orders count paid only, TR-021) merged as
  `d682b2f`; [003](changes/003-admin-orders-list/build.md) (every paid order, 25 a page, full contacts, open in
  place; `.adm-cards` on phones, TR-022) merged as `f1f9d4d`; [002](changes/002-admin-updates-log/build.md) (Updates
  page, per-account dot, one migration) built on `feature/tr-018-admin-updates-log`, not committed. EGM reviews ran
  on spec and plan 003 only (owner's choice). 695 tests pass; build passes. Nothing pushed.
- **Left for the owner:**
  - Read December's notes (`apps/web/src/content/updates/2026-12.ts`) and say whether to commit and merge 002.
  - Release: each branch needs `db:migrate:deploy` for `20261211120000_admin_updates_seen` (change 002) and
    `20261207120000_store_delivery_link` if not yet applied; the owner's go-ahead per release.
  - Push `master` when ready; delete `chore/tr-001-setup-cycle` if not wanted.
- **Next:** TR-016 (`deliveryUrl` in the API contract), then TR-017 or TR-002.
- **Still running:** nothing; the dev server is stopped. Chrome has a tab on the local sign-in page.
- **Settings changed and not put back:** local database only: migration `20261211120000_admin_updates_seen`
  applied; a refunded sandbox TEST order (TEST Refund003) stays; the test manager's and owner's `updatesSeenMonth`
  are set; more local jobs went dead against the dummy email key. The 34 walk TEST orders were deleted.
- **Slowed down by:**
  - Chrome autofills the owner's saved back-office login on the local sign-in page; it must be cleared before every
    test sign-in. Now in [testing.md](testing.md) ("Before each run").
  - New CSS class names clashed with existing ones (`.adm-order`, `.adm-order-row`) and the layout broke silently.
    Grep `admin.css` for a class name before using it: added to [testing.md](testing.md).
  - `prisma generate` fails on Windows while the dev server runs (`EPERM` on the engine file); stop the server
    first. Now in [testing.md](testing.md).
  - Chrome's window could not be resized for phone width; the built-in browser's mobile emulation was used instead.

## 2026-12-10 - refresh the cycle setup into the newer kit (TR-001)

- **Done:** carried the 2026-11-19 setup from `chore/tr-001-setup-cycle` into the newer kit and brought it up to
  `master` at `2884400` (Zion and Hillside set-up, per-item section order, store-timezone reports, per-location
  delivery link): [CLAUDE.md](../CLAUDE.md), [system-map.md](system-map.md), reviews 01, 04, 06–09,
  [testing.md](testing.md), the smoke checklist (S-16 to S-18), the [index](README.md), [triage](triage.md)
  (TR-016, TR-017), [build note](changes/001-setup-cycle/build.md). Restored the sprint-era docs from git into
  [reference/](reference/README.md), with `openapi/` and `menus/` back where code reads them (the `old-docs/` move
  had broken `openapi:validate` and the seed); removed `old-docs/`. Merged `.gitignore`, `README.md` and `REVIEW.md`.
  All checks run against the local database: 664 tests pass, build passes, format fails (TR-008). Partial smoke
  run: [runs/2026-12-10-smoke.md](runs/2026-12-10-smoke.md). Drift check: four stale line references fixed.
  Committed on `chore/tr-001-setup-cycle-refresh` and merged into `master` locally on the owner's word; not pushed.
- **Left for the owner:**
  - Delete `chore/tr-001-setup-cycle` (superseded) if wanted, and push `master` when ready.
  - TR-017: decide on a guard against a non-local database for tests, seeds and the dev server.
  - The questions still in the [index](README.md#questions).
  - Answered the same day: the three domains, one pm2 process per location, Zion and Hillside live, backups not
    needed for now (TR-015 closed).
- **Next:** TR-016 (add `deliveryUrl` to `docs/openapi/v1.yaml`) as a quick light change, then TR-017 or TR-002
  through the full path.
- **Still running:** nothing. The dev server is stopped.
- **Settings changed and not put back:** both `.env` files now name the local `harolds` database (on purpose, owner's
  word). The local database has the `20261207120000_store_delivery_link` migration applied; 12 waiting local jobs
  failed or went dead against the dummy email key. The delivery button was switched off and back on.
- **Slowed down by:**
  - The sprint-era docs had been moved out of `docs/`, which silently broke the seed and the API contract check.
    Now in [reference/README.md](reference/README.md) and `CLAUDE.md` ("Conventions"): `docs/menus/` and
    `docs/openapi/` are read by code.
  - The local `.env` named a production database, found only by reading it before running the tests. Now the first
    rule under "Safety" in `CLAUDE.md` and a step in [testing.md](testing.md).
  - Two copies of the setup (the committed branch and a fresh kit) had to be reconciled: not likely to repeat.

## 2026-11-19 - set up the development cycle (TR-001)

- **Done:** filled in `CLAUDE.md`, [system-map.md](system-map.md), nine system reviews in
  [system-review/](system-review/README.md), [testing.md](testing.md), the smoke checklist, the
  [index](README.md), `REVIEW.md`'s generated paths and the [triage log](triage.md) (TR-001 to TR-012). Copied the
  missing `SDLC-GUIDE.md` in from `../SDLC/`. Restored the 47 deleted sprint-era docs from `448777d` into
  [reference/](reference/README.md), except the menu workbook and `openapi/v1.yaml`, which went back to their
  original paths because code reads them. Pointed the root `README.md`'s doc links at `docs/reference/`. Ran every
  check (install, generate, typecheck, lint, test, openapi, verify, build, format) and walked the smoke checklist:
  [runs/2026-11-19-smoke.md](runs/2026-11-19-smoke.md), 15 of 15 pass. Nothing committed.
- **Later the same session:** the owner answered the open questions (wallets on, `TRUST_PROXY=1`, Node v22.23.2
  and pnpm 9.15.0 in production, no backups ever, no "ready" email wanted) and gave read-only access to the
  production database (Tamery "OVH"). From it: TR-005 closed (6 card sales without the ZIP, fixed since Sprint
  19), TR-006 closed (local database only), and three new lines: TR-013 (35 kitchen cancels, none refunded),
  TR-014 (96 "unacknowledged" manager emails for 103 orders), TR-015 (no backups). The handover file is renamed
  in git (`git mv -f docs/HANDOVER.md docs/handover.md`, staged, not committed).
- **Left for the owner:**
  - TR-015: take an off-box backup of the production database now (`pnpm backup` on the server, then copy the dump
    off the box) and try a restore into a separate database.
  - Answered already: the 35 kitchen cancels were staff clearing fulfilled orders (TR-013), the board stays for
    later use, and the "unacknowledged order" email is left as it is for now (TR-014 closed as deferred, later
    work T-010).
  - The remaining questions in the [index](README.md#questions).
  - Decide whether the 47 deleted files under `docs/` are committed as deleted (their copies are in
    `docs/reference/`).
- **Next:** put TR-002 (the development guard against real email and Sentry) through the full path as the first
  real task.
- **Still running:** nothing. The dev server is stopped and port 3000 is free. The built-in browser still has a
  tab open on `http://localhost:3000/kitchen`.
- **Settings changed and not put back:** none in `.env` or the product. In the local database: test order HC-001
  (`REFUNDED`) stays; the 7 jobs that were waiting failed against the dummy key and will go dead; "2 PC Whole
  Dinner" was set sold out and back to available.
- **Slowed down by:**
  - The global pnpm (11.x launcher) hung twice for about 15 minutes on `install` with no output; `npx
    pnpm@9.15.0` installed in 5 s. Now in `CLAUDE.md` "Commands" and [testing.md](testing.md).
  - On Windows an empty environment variable is dropped, so `EMAIL_API_KEY=""` does not override `.env`; the run
    needs a non-empty dummy value. Now in [testing.md](testing.md) and the "Run locally" command.
  - `SDLC-GUIDE.md` was missing from the copied kit and was found in `../SDLC/`: not likely to repeat.

<!--
Entry format. Copy it above the newest entry at the end of every session.

## YYYY-MM-DD - what the session was about (TR-nnn, PR n)

- **Done:** what changed and where it is written (change folder, pull request).
- **Left for the owner:** decisions, approvals, things only the owner can run.
- **Next:** the first thing the next session should do.
- **Still running:** servers, watchers, background jobs, or "nothing".
- **Settings changed and not put back:** or "none".
- **Slowed down by:**
  - what cost time (a missing tool, a wrong assumption, a step that had to be rediscovered), and where the rule
    that prevents it now lives (CLAUDE.md section, docs/testing.md), or "not likely to repeat".
-->
