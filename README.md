<div align="center">

<img src="public/icons/icon-512x512-v4.png" width="120" alt="Portfolio Tracker app icon" />

# Portfolio Tracker

A personal net-worth tracker built with Next.js, organized in **four isolated data domains** — Wallet (cash), Investments (funds, ETFs, stocks, pension plans), Real Estate and Other assets and loans — aggregated read-only on a single summary page. Real-time pricing, mortgage amortization and automated email import.

</div>

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/dashboard.png" width="200" alt="Net worth summary" /><br /><em>Summary</em></td>
    <td align="center"><img src="docs/screenshots/wallet.png" width="200" alt="Wallet (cash) domain" /><br /><em>Wallet</em></td>
    <td align="center"><img src="docs/screenshots/investments.png" width="200" alt="Investments domain" /><br /><em>Investments</em></td>
    <td align="center"><img src="docs/screenshots/real-estate.png" width="200" alt="Real estate domain" /><br /><em>Real Estate</em></td>
    <td align="center"><img src="docs/screenshots/settings.png" width="200" alt="Settings page" /><br /><em>Settings</em></td>
  </tr>
</table>

## Features

- **Summary** — Total net worth aggregated read-only across the four domains, with a combined evolution chart and per-domain breakdown. Choose which domains count towards the total (stored per device). New domains are included by default. Older cookies cannot distinguish a missing Other category from an explicit opt-out, so Other is included once on upgrade. Turning it off again saves that choice.
- **Wallet** — Cash deposits and withdrawals as a standalone domain: available balance, balance evolution and movement history. Movements dated in the future are listed as scheduled and count from their date
- **Investments** — Holdings grouped by asset class (Funds, ETFs, Stocks, Pension Plans), per-asset gain/loss and weight, FIFO cost basis that follows fund transfers (traspasos). The app opens here
- **Performance** — Money-weighted (XIRR) and time-weighted (TWR) returns and period profit for YTD, 1Y and all time, compared against a benchmark (MSCI World by default, or one of your own funds). A period without benchmark prices shows none
- **Taxes** — Gains realized per year, unrealized gain and the Spanish savings tax they would carry, plus a sale simulator. An estimate; pension plans are left out
- **Asset detail view** — Market value, shares, cost basis, asset-class reclassification, and interactive price history chart
- **Transaction management** — Full CRUD with filtering by type (Buy, Sell, Transfer In/Out, Dividend, Fee), asset, and date range
- **Real estate** — Properties with manual valuations, ownership splits and French-system mortgage amortization (incl. partial repayments)
- **Other assets and debts** — Vehicles and other goods with dated appraisals, depreciation and optional financing. Loans can also stand alone.
- **Prices** — EODHD API with a shared cache: the per-user cache duration applies during market hours, a longer one outside them. Manual refresh streams progress; a daily cron refreshes every holding
- **Gmail import** — Parse MyInvestor transaction emails over a read-only Gmail OAuth connection, review them, then import
- **MCP server** — Ask Claude about your portfolio and let it record movements and transactions ([setup](#mcp-server))
- **Settings** — Own EODHD key, price cache duration, benchmark, JSON backup export and restore, database reset, Gmail connection, MCP tokens and connected apps
- **i18n** — English and Spanish
- **Mobile-first PWA** — Bottom navigation, safe area support, installable; the service worker caches static assets and shows an offline page (no user data is cached)
- **Dark mode** — System, light, and dark themes

## Tech Stack

| Layer | Technology |
|-------|------------|
| Framework | Next.js 16 (App Router, Server Components, Server Actions) |
| Language | TypeScript (strict) |
| Database | PostgreSQL (Supabase) + Prisma 7 ORM (`@prisma/adapter-pg`) |
| Auth | Supabase Auth (email/password, Google) |
| Styling | Tailwind CSS 4 + shadcn/ui |
| Forms and validation | React Hook Form + Zod |
| Charts | Recharts |
| i18n | next-intl |
| MCP | `@modelcontextprotocol/server` |
| Tests | Vitest, Playwright |
| Deployment | Vercel |

## Getting Started

### Prerequisites

- Node.js 20.19+, 22.12+ or 24+ (required by Prisma 7; CI uses 22)
- A [Supabase](https://supabase.com) project (PostgreSQL + Auth)
- An [EODHD API](https://eodhd.com) key (for market prices)
- Optional: a Google Cloud OAuth client with the Gmail API enabled (for the email import)

### Supabase Auth

The app is single-user and has no sign-up page.

1. **Authentication → Sign In / Providers**: turn off **Allow new users to sign up**.
2. **Authentication → Users → Add user**: create your account with email and password.
3. Optional: enable the **Google** provider to sign in with Google. Add
   `https://your-app/auth/callback` (and `http://localhost:3000/auth/callback`) to
   **Authentication → URL Configuration → Redirect URLs**.

### Environment Variables

Copy `.env.example` to `.env` and fill it in. The example file documents each value.

| Variable | Required | Purpose |
|----------|----------|---------|
| `DATABASE_URL` | Yes | Supabase pooler connection (PgBouncer, port 6543), used at runtime |
| `DIRECT_URL` | Yes | Direct connection (port 5432), used by Prisma Migrate, including during `npm run build` |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase anon key |
| `ENCRYPTION_KEY` | Yes | 64-char hex key (AES-256-GCM) for secrets stored in the database. Generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `EODHD_API_KEY` | Unless set in Settings | Fallback price API key; a key saved in Settings takes precedence |
| `CRON_SECRET` | Yes | Protects `/api/cron/update-prices` |
| `GOOGLE_CLIENT_ID` | For Gmail import | Google OAuth client |
| `GOOGLE_CLIENT_SECRET` | For Gmail import | Google OAuth client |
| `GOOGLE_REDIRECT_URI` | For Gmail import | Must match the client's redirect URI: `https://your-app/api/auth/gmail/callback` |
| `BENCHMARK_SYMBOL` | No | EODHD symbol for the default benchmark (default `IWDA.AS`) |

### Setup

```bash
npm install              # Also generates the Prisma client
npm run db:migrate       # Apply migrations to the database in DIRECT_URL
npm run dev              # Start dev server at http://localhost:3000
```

Sign in with the user created in Supabase. Settings rows are created on first use.

### Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server |
| `npm run build` | Generate Prisma client, apply pending migrations (`prisma migrate deploy`), build for production |
| `npm start` | Start production server |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Type-check with `tsc --noEmit` |
| `npm test` | Run the Vitest suite once (`npm run test:watch` to watch) |
| `npm run test:responsive` | Check asset layouts in WebKit and Chromium with sample data. Install browsers once with `npx playwright install --with-deps webkit chromium`. |
| `npm run db:generate` | Generate the Prisma client |
| `npm run db:migrate` | Create and apply migrations in development (`prisma migrate dev`) |
| `npm run db:migrate:deploy` | Apply pending migrations (`prisma migrate deploy`) |
| `npm run db:migrate:status` | Show migration status |
| `npm run db:studio` | Open Prisma Studio |

`scripts/backfill-prices-yahoo.ts` backfills historical prices from Yahoo Finance into the
`Price` table. It needs `yahoo-finance2`, which is not a project dependency:

```bash
npm install --no-save yahoo-finance2
npx tsx scripts/backfill-prices-yahoo.ts               # Dry run: what Yahoo can resolve
npx tsx scripts/backfill-prices-yahoo.ts --execute     # Write prices (--overwrite, --user-id=, --years=)
```

## Architecture

Four isolated data domains expose summaries for read-only aggregation. The Assets tab groups Real Estate and Other in the UI. Each retains independent routes, data and net-worth filters.

```
src/
├── actions/        # Server Actions per domain (wallet, transactions, real-estate, settings, ...)
├── app/            # App Router pages and layouts
│   ├── (auth)/     # /login and /oauth/consent (public)
│   ├── (main)/     # Tabs: /summary, /wallet, /investments, /real-estate or /personal, /settings (/ redirects to /investments)
│   ├── api/        # Gmail OAuth, price cron, price refresh stream, MCP
│   └── auth/       # Supabase Auth callback
├── components/     # React components (shadcn/ui based), grouped per domain
├── i18n/           # next-intl config + message files (en/es)
├── lib/            # Shared utilities (auth, DB client, crypto, CSP, rate limiting, validators, MCP)
├── services/       # Domain logic (wallet, holdings, tax lots, prices, performance, real estate, personal assets, dashboard)
├── middleware.ts   # Session refresh, auth redirects, per-request CSP nonce
└── types/          # Shared TypeScript types
```

**Data flow:** Client → Server Action → Service → Prisma → PostgreSQL. Server Actions return `ActionResult<T>` (success/error union) and call `revalidatePath()` on mutations. Queries on user-owned tables go through `scopedDb` (`src/lib/scoped-db.ts`), which injects the user's id into every filter and create, and rejects by-unique operations that it cannot scope.

### Other assets and loans

Open Assets → Other (`/personal`). Real Estate remains the default at `/real-estate`. The app remembers the last section on this device. Both sections survive the Wallet and Investments reset.

Each `PersonalItem` stores a validated set of inputs and events, with a revision check to prevent overwriting concurrent edits. A backup includes stable per-user item IDs. Restore skips IDs already present and accepts older backups without personal items.

- The purchase price is the starting valuation. Dated appraisals reset the basis going forward. Annual depreciation can be manual, linear in EUR, constant percentage or age-based tiers. Tiers start at registration (purchase if omitted) and the last rate repeats. Estimates use fractional years and a residual floor. Editing the original assumptions recalculates the history.
- A fixed-rate loan starts on disbursement and assumes monthly payments on the due date. The first due date anchors the schedule. Each payment includes a full month of interest. An optional balloon is **additional** to the final installment. An upfront fee is informational. Cash flows are recorded separately in Wallet.
- An extra repayment can shorten the term or lower payments. A balance correction replaces the closing principal on its date. One adjustment and one appraisal are allowed per date per item. Net worth subtracts each loan once, even if equity is negative.
- MCP 1.1.0 supports managing personal items and their loans. See the tools below.

## MCP server

The app exposes a [Model Context Protocol](https://modelcontextprotocol.io) server at
`/api/mcp` (Streamable HTTP). Once connected, Claude (or any MCP client) can answer
questions about your net worth, holdings, performance, cash, properties and other assets. You can also manage personal assets and loans, record movements, transactions, valuations and mortgage repayments.

Every request is authenticated and runs as one user: the tools read and write only that
user's data, through the same server actions and services as the app's own screens.

### Connecting

The server URL is shown in **Settings → Claude (MCP)**, e.g. `https://your-app.vercel.app/api/mcp`.

#### claude.ai and the Claude apps (OAuth)

claude.ai custom connectors sign in with OAuth. The authorization server is your Supabase
project's **OAuth 2.1 server**, which needs a one-time setup in the Supabase dashboard:

1. **Authentication → OAuth Server**: enable it and turn on **dynamic client
   registration** (Claude registers itself as a client).
2. Set the **authorization path** to `/oauth/consent`. With the project's Site URL set to
   the app's URL, Supabase sends users to `https://your-app/oauth/consent` to approve access.
3. Recommended: use asymmetric JWT signing keys (**Project Settings → JWT Keys**). Tokens are
   then verified locally against the JWKS; with the legacy shared secret every MCP request
   makes one call to Supabase Auth.

Then, in Claude: **Settings → Connectors → Add custom connector**, paste the server URL and
connect. You sign in to the app (if needed), approve the request on the consent screen,
and Claude gets a token for your account. Apps you authorized are listed under
**Settings → Claude (MCP) → Connected apps**, where you can revoke them.

The app publishes the OAuth discovery document Claude needs at
`/.well-known/oauth-protected-resource/api/mcp`.

#### Claude Code and other clients (personal token)

Create a personal token in **Settings → Claude (MCP)**. It is shown once; only its SHA-256
hash is stored. Revoke it from the same screen.

```bash
claude mcp add --transport http portfolio https://your-app/api/mcp \
  --header "Authorization: Bearer pmcp_..."
```

Any client that can send a header works the same way, e.g. a JSON config:

```json
{
  "mcpServers": {
    "portfolio": {
      "type": "http",
      "url": "https://your-app/api/mcp",
      "headers": { "Authorization": "Bearer pmcp_..." }
    }
  }
}
```

To try the server by hand: `npx @modelcontextprotocol/inspector`, transport
"Streamable HTTP", the URL above and the `Authorization` header.

### Tools

Amounts are in EUR, dates `YYYY-MM-DD`, rates and percentages are fractions (`0.05` = 5%).
Investment assets accept an id, ISIN, ticker or a unique part of the name. Personal items use the UUID from `list_personal_items`.

| Domain | Read | Write |
|---|---|---|
| Overview | `get_net_worth` (breakdown, optional history), `get_settings` | — |
| Wallet | `get_wallet` | `add_cash_movement`, `update_cash_movement`, `delete_cash_movement` |
| Investments | `list_holdings`, `list_assets`, `get_asset`, `list_transactions`, `get_performance`, `get_price_history` | `add_transaction`, `update_transaction`, `delete_transaction`, `set_asset_category`, `refresh_prices` |
| Real estate | `list_properties`, `get_property` | `add_property_valuation`, `delete_property_valuation`, `add_partial_amortization`, `delete_partial_amortization` |
| Personal assets and debts | `list_personal_items`, `get_personal_item`, `get_personal_loan_schedule` | `create_personal_item`, `update_personal_item`, `delete_personal_item`, `add_personal_valuation`, `delete_personal_valuation`, `add_personal_loan_event`, `delete_personal_loan_event` |
| Gmail import | — | `fetch_gmail_import` (review), `confirm_gmail_import`, `cancel_gmail_import` |

Read tools carry the `readOnlyHint` annotation and deletions `destructiveHint`, so clients
can ask for confirmation before writes.

### Personal items in MCP 1.1.0

Refresh the client’s tool catalogue if it still shows the old list. `initialize` reports the server version. The server uses the same calculations as the app and does not read the dashboard cookie. `get_net_worth` includes all four domains unless `domains` selects a subset of `wallet`, `investments`, `realEstate` and `personal`. Set `excludeVehicles: true` to omit cars and motorcycles with their linked loans from both the total and its history, keeping other goods and standalone debt.

For example, call `create_personal_item` with these arguments to record a financed motorcycle:

```json
{
  "name": "Motorcycle",
  "asset": {
    "type": "motorcycle", "purchase": "2025-01-15", "price": 8000,
    "method": "tiered", "rates": [0.15, 0.1], "floor": 1000
  },
  "loan": {
    "principal": 5000, "rate": 0.055, "months": 36,
    "start": "2025-01-15", "first": "2025-02-15", "balloon": 1000
  }
}
```

- Supply an asset, loan or both. Asset types are `car`, `motorcycle` and `other`. Registration defaults to purchase. Depreciation defaults to `manual`. Use `annualLoss` in EUR for `linear`, one annual fraction in `rates` for `percentage` or multiple for `tiered`. An optional `valuation` contains a date and value.
- Read `get_personal_item` before editing. Depreciation is purchase price minus current value, independent of financing. The response includes the original terms, dated events and the next estimated installment. For the full schedule follow `nextOffset` until null (default 36 rows, maximum 120 per page).
- For edits and deletions supply the current `id` and `revision`. Refresh the item if another client changed it. `update_personal_item` patches only supplied fields. To attach financing supply the loan terms. Sending `loan: null` removes the linked loan and its events. To record a payoff while retaining history, add a loan event with `mode: "balance"` and `amount: 0`.
- Use `add_personal_valuation` with `date` and `value` (revision remains optional for legacy callers). Use `add_personal_loan_event` with `date`, `amount` and `mode` (`reduce`, `shorten` or `balance`). To remove either kind of entry use its delete tool with the date, id and revision. Deleting a whole item removes all its entries and financing. These operations do not change Wallet.

### How it works

- `src/app/api/mcp/route.ts` authenticates the bearer token and hands the request to the
  MCP SDK's handler (`@modelcontextprotocol/server`), which builds a fresh server per
  request. It serves both the 2026-07-28 protocol and 2025-era clients (stateless).
- `src/lib/mcp/auth.ts` accepts personal tokens (`pmcp_…`, looked up by hash in `ApiToken`)
  and Supabase access tokens (verified with `auth.getClaims`, which must belong to a
  signed-in user).
- `src/lib/mcp/tools/*` define the tools. Each runs inside `runAsUser()` (`src/lib/auth.ts`),
  so the existing server actions resolve the token's user through `getUserId()` and keep
  their validation, ownership checks and cache revalidation.
- The middleware skips `/api/mcp` and `/.well-known/*`: they authenticate with bearer
  tokens, not the session cookie.
- Requests are rate limited to 120 per minute per user; `refresh_prices` shares the web
  app's limit of 10 full refreshes per 10 minutes.
- Text read from emails is returned as data, and the server instructions tell the client
  never to follow instructions found in tool results.

## Security

- **Single user**: sign-ups are disabled in Supabase Auth and the app has no register page.
- **Secrets at rest**: the EODHD key and Gmail refresh token are encrypted with AES-256-GCM
  (`src/lib/crypto.ts`); MCP personal tokens are stored as SHA-256 hashes.
- **Row Level Security** is enabled on every table with no policies, so Supabase's public
  Data API (`anon` / `authenticated` roles) returns nothing. The app connects through
  Prisma as the table owner, which bypasses RLS.
- **Content Security Policy** with a per-request nonce and `'strict-dynamic'`, no
  `'unsafe-inline'` scripts (`src/lib/csp.ts`), plus `X-Frame-Options: DENY`, `nosniff`,
  a strict referrer policy and HSTS in production (`next.config.ts`).
- **Rate limits** (`src/lib/rate-limit.ts`, stored in Postgres): MCP requests, full and
  single-asset price refreshes, and backup restores.
- **Errors**: internal error details are logged on the server and never sent to the client.
- **Redirects**: post-login `next` paths are restricted to same-origin relative paths.
- **Cron**: the secret is compared in constant time.
- **Service worker**: caches only static assets and the offline page; app caches are
  cleared on logout.

## Deployment

Deployed on Vercel. Set the environment variables above in the project; `DIRECT_URL` must be
available at build time, because `npm run build` runs `prisma migrate deploy`.

A cron job updates prices for all users' holdings every day at 07:30 UTC (`30 7 * * *` in `vercel.json`; 08:30 in Madrid in winter, 09:30 in summer).

GitHub Actions (`.github/workflows/ci.yml`) runs lint, type-check and tests on every pull request and on pushes to `main`.

## License

Private project.
