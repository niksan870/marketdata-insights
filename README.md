# Market Insights

Full-stack market data platform: React frontend with OIDC login, FastAPI gateway, FastAPI market-data service backed by CoinGecko, and Keycloak for authentication.

## Architecture

```
Browser
  |  Auth Code + PKCE
  v
Keycloak :8080  ───────────────────────────────┐
  |  JWT (RS256)                                │ JWKS endpoint
  v                                             │
React Frontend :5173                            │
  |  GET /api/asset/{symbol}                    │
  |  Authorization: Bearer <token>              │
  v                                             │
api_server :8000  <──── validates JWT via ──────┘
  |  GET /market/{symbol}  (internal Docker network)
  v
market-data :8001  ──> CoinGecko free API (no key required)
```

| Component   | Tech                              | Port |
|-------------|-----------------------------------|------|
| Keycloak    | quay.io/keycloak/keycloak:24      | 8080 |
| api_server  | FastAPI (JWT gateway + watchlist)  | 8000 |
| market-data | FastAPI (CoinGecko adapter)        | 8001 |
| frontend    | React + Vite + TailwindCSS + react-oidc-context | 5173 |

### Service Responsibilities

- **api_server** (Service A) — public-facing API gateway. Validates the Keycloak JWT on every request, proxies market data requests to the internal market-data service, and manages per-user watchlists (SQLite).
- **market-data** (Service B) — internal market data service. Owns the CoinGecko integration: fetches prices with timeout/retry logic, resolves ticker symbols to CoinGecko IDs via a locally cached coins database (SQLite), and normalizes all responses into a stable `AssetSnapshot` schema. Optionally generates AI-powered market summaries.
- **frontend** — React SPA. Handles OIDC login (Authorization Code + PKCE), typeahead search with debounced suggestions, a persistent per-user watchlist with live price refresh, and loading/empty/error states.

## Public API — CoinGecko

market-data uses the [CoinGecko free `/simple/price` endpoint](https://docs.coingecko.com/reference/simple-price). No API key is required. The service normalizes the response into a consistent `AssetSnapshot` schema and caches results for 60 seconds to stay well within CoinGecko's rate limits. Requests are retried up to 3x with exponential backoff via `tenacity`.

On startup, market-data fetches the full [CoinGecko `/coins/list`](https://docs.coingecko.com/reference/coins-list) (14,000+ coins) into a local SQLite database. This enables instant typeahead search and accurate symbol-to-ID resolution (e.g. `BTC` -> `bitcoin`). The list refreshes every 24 hours.

CoinGecko was chosen because it is free, requires no registration, supports all major crypto assets, and returns market cap and 24h change in a single request.

## Quick Start

### 1. Clone and configure

```bash
git clone <repo-url>
cd market-insights
cp .env.example .env
# Edit .env — set KEYCLOAK_ADMIN and KEYCLOAK_ADMIN_PASSWORD
```

### 2. Start all services

```bash
docker compose up --build
```

Keycloak takes ~30s to start. The other services wait for it via `healthcheck`.

The `market-insights` realm is imported automatically from `keycloak/realm.json` on first boot. It includes:
- Client: `frontend` (public, Authorization Code + PKCE, `S256` challenge method)
- User: `testuser` / `testpass`

### 3. Open the app

Go to **http://localhost:5173** and sign in with `testuser` / `testpass`.

After login you can:
- Type in the search bar to find any crypto asset (debounced typeahead with 300ms delay)
- Click a result to view its current price, 24h change, and market cap
- Add assets to your personal watchlist (up to 3) — watchlist data persists across sessions
- Watchlist cards auto-refresh every 60 seconds

## Environment Variables

Only two variables are needed in `.env`:

| Variable                  | Description                     |
|---------------------------|---------------------------------|
| `KEYCLOAK_ADMIN`          | Keycloak admin console username |
| `KEYCLOAK_ADMIN_PASSWORD` | Keycloak admin console password |

### Optional: AI-powered summaries

| Variable       | Description                                      | Default |
|----------------|--------------------------------------------------|---------|
| `AI_PROVIDER`  | `openai`, `anthropic`, or `none` (disabled)      | `none`  |
| `AI_API_KEY`   | API key for the chosen provider                  | (empty) |
| `AI_MODEL`     | Model override (e.g. `gpt-4o-mini`, `claude-haiku-4-5-20251001`) | auto    |

When `AI_PROVIDER=none` (default), the app works normally — the AI summary section is simply hidden. To enable it, add the variables to your `.env`:

```bash
AI_PROVIDER=anthropic
AI_API_KEY=sk-ant-...
```

AI summaries are clearly labeled as AI-generated and include a disclaimer ("AI-generated summary — not financial advice."). They are only generated for watchlist items (which pass `ai=true`). Search results never trigger AI calls. Results are cached separately with a 60s TTL.

All other configuration is set directly in `docker-compose.yml`:

| Variable              | Service     | Value (Docker network)                                                    |
|-----------------------|-------------|---------------------------------------------------------------------------|
| `KEYCLOAK_JWKS_URL`   | api_server  | `http://keycloak:8080/realms/market-insights/protocol/openid-connect/certs` |
| `KEYCLOAK_ISSUER`     | api_server  | `http://localhost:8080/realms/market-insights`                            |
| `PRICING_ENGINE_URL`  | api_server  | `http://market-data:8001`                                                 |
| `VITE_KEYCLOAK_URL`   | frontend    | `http://localhost:8080`                                                   |
| `VITE_KEYCLOAK_REALM` | frontend    | `market-insights`                                                         |
| `VITE_KEYCLOAK_CLIENT_ID` | frontend | `frontend`                                                               |
| `VITE_API_URL`        | frontend    | `http://localhost:8000`                                                   |

## OIDC / Security

- **Identity provider**: Keycloak 24, running in dev mode with auto-imported realm
- **Frontend flow**: Authorization Code with PKCE (`S256`), via `react-oidc-context` / `oidc-client-ts`
- **Backend validation**: api_server fetches Keycloak's JWKS endpoint, caches keys for 5 minutes, and validates every incoming JWT (RS256, issuer check). All `/api/*` endpoints require a valid bearer token.
- **No hardcoded secrets**: Keycloak admin credentials live in `.env` (git-ignored). AI API keys are also in `.env`. All service URLs are configured via environment variables in `docker-compose.yml`.
- **Public client**: The `frontend` Keycloak client is configured as a public client (no client secret) with PKCE enforcement — the standard approach for SPAs.

## API Reference

### api_server (authenticated gateway) — port 8000

All `/api/*` endpoints require `Authorization: Bearer <access_token>`.

```
GET /health
-> {"status": "ok", "service": "api_server"}

GET /api/asset/{symbol}[?id=<coingecko_id>&ai=true]
-> AssetSnapshot JSON

GET /api/suggest?q=<query>
-> [{"id": "bitcoin", "symbol": "btc", "name": "Bitcoin"}, ...]

GET /api/watchlist
-> {"items": [...], "count": 2, "limit": 3}

POST /api/watchlist/{symbol}[?coingecko_id=<id>]
-> {"items": [...], "count": 3, "limit": 3}

DELETE /api/watchlist/{coingecko_id}
-> {"items": [...], "count": 2, "limit": 3}
```

### market-data (internal) — port 8001

```
GET /health
-> {"status": "ok", "service": "market-data"}

GET /market/{symbol}[?id=<coingecko_id>&ai=true]
-> AssetSnapshot JSON

GET /suggest?q=<query>
-> [{"id": "bitcoin", "symbol": "btc", "name": "Bitcoin"}, ...]
```

### AssetSnapshot schema

```json
{
  "symbol": "BTC",
  "name": "Bitcoin",
  "price_usd": 67432.10,
  "change_24h_pct": 2.34,
  "market_cap_usd": 1327000000000,
  "source": "coingecko",
  "last_updated": "2025-01-15T12:00:00+00:00",
  "sentiment": "bullish",
  "ai_summary": "Bitcoin shows strong momentum...",
  "ai_disclaimer": "AI-generated summary - not financial advice."
}
```

The `sentiment`, `ai_summary`, and `ai_disclaimer` fields are `null` when `AI_PROVIDER=none`.

## Example Usage

### Via the browser (recommended)

1. Open http://localhost:5173
2. Click "Sign In" — you'll be redirected to Keycloak
3. Log in with `testuser` / `testpass`
4. Type "btc" in the search bar — select "Bitcoin" from the dropdown
5. Click "+ Add" to add it to your watchlist

### Via curl

```bash
# 1. Get a token from Keycloak (direct access grant)
TOKEN=$(curl -s -X POST \
  http://localhost:8080/realms/market-insights/protocol/openid-connect/token \
  -d grant_type=password \
  -d client_id=frontend \
  -d username=testuser \
  -d password=testpass \
  | python3 -c "import sys,json; print(json.load(sys.stdin)['access_token'])")

# 2. Search for an asset
curl -H "Authorization: Bearer $TOKEN" \
  "http://localhost:8000/api/suggest?q=eth"

# 3. Fetch market data
curl -H "Authorization: Bearer $TOKEN" \
  http://localhost:8000/api/asset/ETH?id=ethereum

# 4. Add to watchlist
curl -X POST -H "Authorization: Bearer $TOKEN" \
  "http://localhost:8000/api/watchlist/ETH?coingecko_id=ethereum"

# 5. View watchlist
curl -H "Authorization: Bearer $TOKEN" \
  http://localhost:8000/api/watchlist

# 6. Remove from watchlist
curl -X DELETE -H "Authorization: Bearer $TOKEN" \
  http://localhost:8000/api/watchlist/ethereum

# Direct market-data access (no auth, internal service)
curl http://localhost:8001/market/SOL
curl http://localhost:8001/suggest?q=doge
```

## Local Development (without Docker)

You still need Keycloak running (use Docker for just Keycloak, or point to an external instance).

```bash
# market-data
cd market-data
pip install -r requirements.txt
DB_PATH=./coins.db uvicorn app.main:app --port 8001 --reload

# api_server (in a separate terminal)
cd api_server
pip install -r requirements.txt
export KEYCLOAK_ISSUER=http://localhost:8080/realms/market-insights
export KEYCLOAK_JWKS_URL=http://localhost:8080/realms/market-insights/protocol/openid-connect/certs
export PRICING_ENGINE_URL=http://localhost:8001
export DB_PATH=./watchlist.db
uvicorn app.main:app --port 8000 --reload

# frontend (in a separate terminal)
cd frontend
npm install
npm run dev
```

## Project Structure

```
market-insights/
├── docker-compose.yml          # Full orchestration (4 services)
├── .env.example                # Required env vars template
├── keycloak/
│   └── realm.json              # Auto-imported realm (client + test user)
├── api_server/                 # Service A — API Gateway
│   ├── Dockerfile
│   ├── requirements.txt
│   └── app/
│       ├── main.py             # FastAPI app, /api/asset proxy, /api/suggest proxy
│       ├── auth.py             # JWT validation via Keycloak JWKS
│       ├── config.py           # pydantic-settings
│       ├── db.py               # SQLite watchlist persistence
│       └── watchlist.py        # /api/watchlist CRUD endpoints
├── market-data/                # Service B — Market Data Service
│   ├── Dockerfile
│   ├── requirements.txt
│   └── app/
│       ├── main.py             # FastAPI app, /market/{symbol}, /suggest
│       ├── db.py               # CoinGecko coins list cache (SQLite)
│       ├── config.py           # pydantic-settings
│       └── ai.py               # Optional AI summary (OpenAI / Anthropic)
└── frontend/                   # React SPA
    ├── Dockerfile
    ├── package.json
    ├── vite.config.ts
    └── src/
        ├── main.tsx            # App entry (AuthProvider + QueryClientProvider)
        ├── App.tsx             # Auth gate (loading / error / login / search)
        ├── auth/oidcConfig.ts  # OIDC configuration (PKCE)
        ├── pages/
        │   ├── LoginPage.tsx   # Sign-in landing
        │   └── SearchPage.tsx  # Main app (search + watchlist)
        ├── components/
        │   ├── AssetCard.tsx   # Asset display card (price, change, AI summary)
        │   └── WatchlistPanel.tsx  # Watchlist grid with auto-refresh
        └── hooks/
            ├── useWatchlist.ts # Watchlist CRUD with optimistic updates
            └── useSuggest.ts   # Debounced typeahead search
```
