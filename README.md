<div align="center">

<img src="public/icons/icon-512x512-v4.png" width="120" alt="Portfolio Tracker app icon" />

# Portfolio Tracker

A personal net-worth tracker built with Next.js, organized in **three isolated data domains** — Wallet (cash), Investments (funds, ETFs, stocks, pension plans) and Real Estate — aggregated read-only on a single dashboard. Real-time pricing, mortgage amortization and automated email import.

</div>

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/dashboard.png" width="200" alt="Net worth dashboard" /><br /><em>Dashboard</em></td>
    <td align="center"><img src="docs/screenshots/wallet.png" width="200" alt="Wallet (cash) domain" /><br /><em>Wallet</em></td>
    <td align="center"><img src="docs/screenshots/investments.png" width="200" alt="Investments domain" /><br /><em>Investments</em></td>
    <td align="center"><img src="docs/screenshots/real-estate.png" width="200" alt="Real estate domain" /><br /><em>Real Estate</em></td>
    <td align="center"><img src="docs/screenshots/settings.png" width="200" alt="Settings page" /><br /><em>Settings</em></td>
  </tr>
</table>

## Features

- **Dashboard** — Total net worth aggregated read-only across the three domains, with a combined evolution chart and per-domain breakdown
- **Wallet** — Cash deposits and withdrawals as a standalone domain: available balance, balance evolution and movement history
- **Investments** — Holdings grouped by asset class (Funds, ETFs, Stocks, Pension Plans), per-asset gain/loss and weight, FIFO cost accounting
- **Asset detail view** — Market value, shares, cost basis, asset-class reclassification, and interactive price history chart
- **Transaction management** — Full CRUD with filtering by type (Buy, Sell, Transfer In/Out, Dividend, Fee), asset, and date range
- **Real estate** — Properties with manual valuations, ownership splits and French-system mortgage amortization (incl. partial repayments)
- **Real-time prices** — EODHD API integration with smart caching (shorter TTL during trading hours)
- **Gmail import** — Automatically parse and import MyInvestor transaction emails via OAuth
- **MCP server** — Ask Claude about your portfolio and let it record movements and transactions ([setup](#mcp-server))
- **i18n** — English and Spanish
- **Mobile-first PWA** — Bottom navigation, safe area support, offline-ready with service worker
- **Dark mode** — System, light, and dark themes

## Tech Stack

| Layer | Technology |
|-------|------------|
| Framework | Next.js 16 (App Router, Server Components) |
| Language | TypeScript (strict) |
| Database | PostgreSQL (Supabase) + Prisma ORM |
| Auth | Supabase Auth |
| Styling | Tailwind CSS 4 + shadcn/ui |
| Charts | Recharts |
| Deployment | Vercel |

## Getting Started

### Prerequisites

- Node.js 20+
- PostgreSQL database (or a [Supabase](https://supabase.com) project)
- [EODHD API](https://eodhd.com) key (for market prices)

### Environment Variables

Create a `.env` file in the project root:

```env
DATABASE_URL=           # Supabase pooler connection string
DIRECT_URL=             # Supabase direct connection string (for migrations)

NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=

GOOGLE_CLIENT_ID=       # For Gmail import
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=

CRON_SECRET=            # Protects the price update cron endpoint
EODHD_API_KEY=          # Market data API
```

### Setup

```bash
npm install
npx prisma migrate dev   # Run database migrations
npm run db:seed           # Seed reference data
npm run dev               # Start dev server at http://localhost:3000
```

### Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server |
| `npm run build` | Generate Prisma client + build for production |
| `npm start` | Start production server |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Type-check with `tsc --noEmit` |
| `npm test` | Run the Vitest suite once (`npm run test:watch` to watch) |
| `npm run db:migrate` | Run Prisma migrations |
| `npm run db:studio` | Open Prisma Studio |
| `npm run db:seed` | Seed database with reference data |

## Architecture

Three isolated data domains that never share entities or reference each other; the dashboard is the only cross-domain surface, and it is read-only.

```
src/
├── actions/        # Server Actions per domain (wallet, transactions, real-estate, ...)
├── app/            # App Router pages and layouts
│   ├── (auth)/     # Login and OAuth consent (public)
│   ├── (main)/     # Tabs: / (dashboard), /wallet, /investments, /real-estate, /settings
│   └── api/        # REST endpoints (OAuth callbacks, cron, prices, MCP)
├── components/     # React components (shadcn/ui based), grouped per domain
├── i18n/           # next-intl config + message files (en/es)
├── lib/            # Shared utilities (auth, DB client, validators, series math)
├── services/       # Domain logic (wallet, holdings FIFO, prices, real estate, dashboard)
└── types/          # Shared TypeScript types
```

**Data flow:** Client → Server Action → Service → Prisma → PostgreSQL. Server Actions return `ActionResult<T>` (success/error union) and call `revalidatePath()` on mutations.

## MCP server

The app exposes a [Model Context Protocol](https://modelcontextprotocol.io) server at
`/api/mcp` (Streamable HTTP). Once connected, Claude (or any MCP client) can answer
questions about your net worth, holdings, performance, wallet and properties, and record
movements, transactions, valuations and mortgage repayments for you.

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
Asset arguments accept an id, ISIN, ticker or a unique part of the name.

| Domain | Read | Write |
|---|---|---|
| Overview | `get_net_worth` (breakdown, optional history), `get_settings` | — |
| Wallet | `get_wallet` | `add_cash_movement`, `update_cash_movement`, `delete_cash_movement` |
| Investments | `list_holdings`, `list_assets`, `get_asset`, `list_transactions`, `get_performance`, `get_price_history` | `add_transaction`, `update_transaction`, `delete_transaction`, `set_asset_category`, `refresh_prices` |
| Real estate | `list_properties`, `get_property` | `add_property_valuation`, `delete_property_valuation`, `add_partial_amortization`, `delete_partial_amortization` |
| Gmail import | — | `fetch_gmail_import` (review), `confirm_gmail_import`, `cancel_gmail_import` |

Read tools carry the `readOnlyHint` annotation and deletions `destructiveHint`, so clients
can ask for confirmation before writes.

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

## Deployment

Deployed on Vercel with a cron job that updates prices for all users' holdings every day at 07:30 UTC (`30 7 * * *` in `vercel.json`; 08:30 in Madrid in winter, 09:30 in summer).

## License

Private project.
