# Hands-on testing

_How a change is checked in the running product, by Claude or a person. Checklists are in
[system-review/checklists/](system-review/checklists/README.md); each run is logged in [runs/](runs/README.md)._

## What it is

The product is one Next.js app, so every surface is a web page or an HTTP call on the same local server:
storefront at `/`, admin at `/admin`, kitchen display at `/kitchen`, API under `/api/v1` and `/api/internal`.
Claude drives the pages in the desktop app's built-in browser, calls the API with `curl`, reads the server log and
queries the local PostgreSQL with `psql`. It cannot use a real phone, the Swan kitchen device, the Epson printer,
Apple Pay or Google Pay, or a real inbox.

## Tools

| Need | Tool | Note |
|---|---|---|
| Acting (click, type) | Built-in browser (`mcp__Claude_Browser__*`) at `http://localhost:3000` | NMI Collect.js card fields are cross-origin iframes; type into them by clicking the field, not with form tools |
| Looking (screenshot, page text, UI tree) | Same browser: `read_page`, `get_page_text`, screenshots; `resize_window` for phone width (375 px) | Prefer page text over screenshots |
| Logs | The dev server's output (JSON lines, one per event) | Read them in the same step as the screenshot; most bugs show there first |
| Database | `psql` 18 against the `DATABASE_URL` in `.env` (local `harolds` database) | Read-only queries during a run; never print customer emails or names |
| API | `curl` against `http://localhost:3000` | The health check is `GET /api/v1/health` |

## Set up once

1. Node 24 and PostgreSQL running locally with a `harolds` database (the role needs `CREATEDB` for
   `prisma migrate dev`).
2. `npx pnpm@9.15.0 install --frozen-lockfile`. The globally installed pnpm (an 11.x launcher) hangs on this
   repository without output; the pinned 9.15.0 through `npx` installs in seconds.
3. `.env` at the root (copy `.env.example`, or `node scripts/ensure-env.mjs`, which never overwrites) and
   `packages/db/.env` with the same `DATABASE_URL`, naming `localhost`. The production VPS holds the three
   locations' databases and is reachable from this machine, so a copied production URL would send the tests,
   seeds and job worker there (TR-017).
4. `npx pnpm@9.15.0 db:generate`, `npx pnpm@9.15.0 db:migrate`, `npx pnpm@9.15.0 db:seed:menu`,
   `npx pnpm@9.15.0 db:seed:test-accounts`. The menu seed reads the workbook for `STORE_BRANCH_NAME`
   (`docs/menus/`). The second creates `test-staff@localhost`, `test-manager@localhost` and `test-owner@localhost`;
   their PINs and passwords are set in `packages/db/src/seed/run.ts`. Plain `db:seed` also creates the real
   accounts from `seed-accounts.json`: not for local runs.

## Before each run

- Check that `DATABASE_URL` in both `.env` files names `localhost` before any test, seed or server start.
- In Chrome, the sign-in page may be autofilled with the owner's real back-office login: clear both fields and type
  the test account before submitting.
- After a schema change, stop the dev server before `db:generate` (on Windows it holds Prisma's engine file).
- Before adding a CSS class, search `apps/web/src/app/(admin)/admin.css` for it: `.adm-order` and `.adm-order-row`
  already existed and silently changed a new layout (change 003).
- Check which backend the build talks to. Only a build pointed at the **local** backend (or a named test
  environment) may be walked. `GET /api/v1/health` must show `"paymentEnvironment":"sandbox"`.
- **Start the server with outside services switched off for the run.** The local `.env` holds a real Resend key and
  a real Sentry DSN, and the local store config holds a real manager alert address. Start with dummy values so no
  email or error report leaves the machine (an empty value does not work on Windows: the variable is dropped and
  the app reads `.env` again):

  ```powershell
  $env:EMAIL_API_KEY = "disabled-local-run"; $env:SENTRY_DSN = "disabled"; npx pnpm@9.15.0 dev
  ```

  In the built-in browser this is the `web-local-safe` entry of `.claude/launch.json` (`preview_start`).

  With the dummy key Resend refuses every send and the job goes dead, so nothing is delivered. A DSN that is not a
  URL is skipped by `apps/web/src/lib/errors.ts` (`parseDsn` returns null), so no report is sent.
- Sign in only with test accounts. Test orders use a name starting `TEST` and an email at `@example.test`.
- Pay only with NMI sandbox test cards (`packages/payments/src/test-cards.ts`).
- Note every setting the run will change (sold-out flags, store switch, overrides).

## During the run

- One checklist row at a time: do, look, read the logs, record the result.
- Record what was seen (the text, the count, the state), not "works".
- A row that cannot be done is `blocked` with what is needed, never skipped.
- Something wrong outside the checklist is noted in the run log and gets a triage line.
- Move a test order out of `PAID` within 3 minutes, or the unacknowledged-order alert is enqueued for the manager
  address.

## After the run

- Put back every setting changed. Test orders cannot be deleted through the product: refund or cancel them in
  admin, and list their ids in the run log.
- Write the run log, add its line to the index, open triage lines for failures, update the system review
  ([observed] marks, "Not yet checked").
- Stop what was started (servers, watchers), or say in the handover that it is still running.

## Before a release

- This month's notes file (`apps/web/src/content/updates/YYYY-MM.ts`, a new file for a new month) lists what the
  release ships, in store language, with no file names, ticket IDs or customer data; the owner has read it.
  `npx pnpm@9.15.0 test` fails if the file is not imported or a month appears twice.

## Who does each row

| Mark | Who |
|---|---|
| P | Claude, through the product's interface |
| A | Claude, through the API or logs |
| D | Claude, by reading the database |
| YOU | The owner: needs a real device, a real account, a payment, a judgment of look and feel |

## Limits

- No real printer: print jobs stay `QUEUED` locally; the poll can only be imitated with `curl`.
- No gateway webhooks: NMI cannot reach `localhost`, so webhook convergence is not seen locally.
- No Apple Pay or Google Pay: they need a real device with a saved card and a registered domain.
- No kitchen device: audio unlock, landscape install and the Swan's browser are owner checks.
- No real inbox: receipt layout and spam placement are owner checks.
- Only Chromium in the built-in browser: Safari and Firefox are not covered.
- There is no browser test harness in the repository; the automated tests are Node unit and database tests.
