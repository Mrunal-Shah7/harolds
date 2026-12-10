# Harold's Chicken Oak Lawn

In-house online ordering for Harold's Chicken Oak Lawn. Replaces outsourced third-party ordering with a system the business owns, while continuing to use the existing in-store Epson TM-m30III thermal printer and Swan 1 Pro kitchen display.

**v1 scope:** pickup only, guest checkout only, ASAP orders only. No delivery, accounts, loyalty, promo codes, scheduled orders, or native app.

## Technology choices

| Choice | Why |
|---|---|
| **Next.js 15 App Router** | One long-lived Node app hosting storefront, admin, kitchen display, and API |
| **pnpm workspaces** | Shared types/config/db without publishing packages |
| **PostgreSQL + Prisma** | Local DB on the Ubuntu production server; strong schema and migrations |
| **Integer cents for money** | Avoid float/decimal rounding errors in prices and reconciliation |
| **Tailwind + shadcn/ui** | Shared UI primitives for admin (Sprint 8) and any shared components |
| **NMI** (Sprint 17) | Payment gateway; replaced Square, which was used through Sprint 16 |
| **Epson Server Direct Print** (Sprint 5) | Talks to the existing TM-m30III without new hardware |

## Workspace layout

```
apps/
  web/                 Next.js 15 — storefront, admin, kitchen, API route groups
packages/
  db/                  Prisma schema, client, seed, verify
  types/               Shared enums and domain types
  config/              Env schema, shared TS/ESLint config
  pricing/             Integer-cents quoting
  payments/            NMI gateway (the only package that talks to the processor)
  print/               Kitchen/counter tickets and ePOS-Print XML
  email/               Resend email (only file that imports the Resend SDK)
  notify/              Background job worker, templates, handlers
  mock-api/            Contract mock server
docs/                  The cycle (see docs/README.md); docs/reference/ holds the sprint-era notes and runbooks;
                       docs/menus/harolds-<branch>-menu.xlsx is the menu seed source, one per branch
```

## Prerequisites

- Node.js 24.x
- pnpm 9+ (repo pins via `packageManager`)
- PostgreSQL 14+ running locally
- A database named `harolds` and a role that can connect to it (development migrations also need `CREATEDB` or an explicit shadow database URL)

## Setup (clean clone → seeded app)

```bash
# 1. Install
pnpm install

# 2. Environment
# Edit .env — set DATABASE_URL, NODE_ENV=development, NEXT_PUBLIC_APP_URL
# Prefer: pnpm ensure-env  (creates .env only if missing; never overwrites)

# 3. Generate Prisma client
pnpm db:generate

# 4. Apply migrations (development)
pnpm db:migrate

# 5. Seed this branch's menu + store config (STORE_BRANCH_NAME picks the workbook), then logins
pnpm db:seed:menu
pnpm db:seed:test-accounts   # development logins; real accounts: seed-accounts.json + pnpm db:seed:accounts

# 6. Verify invariants
pnpm db:verify

# 7. Run the app
pnpm dev
```

Open http://localhost:3000 (storefront placeholder), `/admin`, `/kitchen`.

## Documentation

| Doc | Who |
|---|---|
| [`docs/reference/LAUNCH-BLOCKERS.md`](docs/reference/LAUNCH-BLOCKERS.md) | Owner — what must be true before go-live |
| [`docs/reference/OPERATOR-HANDBOOK.md`](docs/reference/OPERATOR-HANDBOOK.md) | Managers — everyday ops index |
| [`docs/reference/DEPLOYMENT.md`](docs/reference/DEPLOYMENT.md) | Developer — deploy / rollback |
| [`docs/reference/CUTOVER-PLAN.md`](docs/reference/CUTOVER-PLAN.md) | Developer + owner — go-live steps (unexecuted) |
| [`docs/reference/HANDOVER.md`](docs/reference/HANDOVER.md) | Future developer — architecture and deferred work |
| [`docs/reference/SECURITY.md`](docs/reference/SECURITY.md) | Incidents and credential rotation |
| [`docs/reference/API-CONTRACT-HANDOFF.md`](docs/reference/API-CONTRACT-HANDOFF.md) | Storefront developer |

## Scripts

| Script | Purpose |
|---|---|
| `pnpm dev` | Next.js development server |
| `pnpm build` | Production build (standalone output) |
| `pnpm typecheck` | Typecheck all workspaces |
| `pnpm lint` | Lint all workspaces |
| `pnpm db:generate` | Generate Prisma client |
| `pnpm db:migrate` | Development migrations (`prisma migrate dev`) — never on production |
| `pnpm db:migrate:deploy` | Production migrations (`prisma migrate deploy`) |
| `pnpm db:seed:menu` | Idempotent menu + store-config seed for this branch (`:burnham` / `:zion` variants refuse the wrong branch) |
| `pnpm db:seed:accounts` | Real back-office accounts from the gitignored `seed-accounts.json`; insert-if-absent, production-safe |
| `pnpm db:seed:test-accounts` | Three fixed test logins; development only |
| `pnpm db:seed` | Menu + real accounts together |
| `pnpm db:verify` | Print seed summary; exit non-zero on invariant violations |

## For the storefront developer

The customer UI lives in `apps/web/src/app/(storefront)/`. Parentheses mean the group name is **not** part of the URL — the storefront is `/`.

- Admin: `apps/web/src/app/(admin)/admin/` → `/admin` (Sprint 8)
- Kitchen: `apps/web/src/app/(kitchen)/kitchen/` → `/kitchen` (Sprint 6)
- API: `apps/web/src/app/(api)/api/` → handlers from Sprint 2

**Do not call the database from the storefront.** Sprint 2 publishes the menu API contract. Until then, build UI against mock data or the placeholder page.

Internal packages (`@harolds/types`, `@harolds/config`, `@harolds/db`) are available — prefer `@harolds/types` for shared enums.
