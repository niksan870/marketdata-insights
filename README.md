# Market Insights

Full-stack market data platform: React frontend with OIDC login, FastAPI gateway, FastAPI market-data service backed by CoinGecko, and Keycloak for authentication.

## Architecture

```
Browser
  │  Auth Code + PKCE
  ▼
Keycloak :8080  ──────────────────────────────────┐
  │  JWT (RS256)                                   │ JWKS endpoint
  ▼                                                │
React Frontend :5173                               │
  │  GET /api/asset/{symbol}                       │
  │  Authorization: Bearer <token>                 │
  ▼                                                │
api_server :8000  ◄──── validates JWT via ─────────┘
  │  GET /market/{symbol}  (internal Docker network)
  ▼
market-data :8001  ──► CoinGecko free API (no key required)
```

| Component   | Tech                          | Port |
|-------------|-------------------------------|------|
| Keycloak    | quay.io/keycloak/keycloak:24  | 8080 |
| api_server  | FastAPI (JWT gateway)         | 8000 |
| market-data | FastAPI (CoinGecko adapter)   | 8001 |
| frontend    | React + Vite + react-oidc-context | 5173 |

## Public API — CoinGecko

market-data uses the [CoinGecko free `/simple/price` endpoint](https://docs.coingecko.com/reference/simple-price). No API key is required. The service normalises the response into a consistent `AssetSnapshot` shape and caches results for 60 seconds to stay well within CoinGecko's rate limits. Requests are retried up to 3× with exponential backoff via `tenacity`.

CoinGecko was chosen because it is free, requires no registration, supports all major crypto assets, and returns market cap and 24 h change in a single request.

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

Keycloak takes ~30 s to start. The other services wait for it via `healthcheck`.

The `market-insights` realm is imported automatically from `keycloak/realm.json` on first boot. It includes:
- Client: `frontend` (public, Auth Code + PKCE)
- User: `testuser` / `testpass`

### 3. Open the app

Go to **http://localhost:5173** and sign in with `testuser` / `testpass`.

## Environment Variables

Only two variables are needed in `.env`:

| Variable                  | Description                            |
|---------------------------|----------------------------------------|
| `KEYCLOAK_ADMIN`          | Keycloak admin console username        |
| `KEYCLOAK_ADMIN_PASSWORD` | Keycloak admin console password        |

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

AI summaries are only generated when `ai=true` is passed as a query parameter (used by watchlist items). Search results never trigger AI calls. Results are cached separately with a 60s TTL.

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

## API Reference

### api_server (authenticated gateway)

```
GET /health
→ {"status": "ok", "service": "api_server"}

GET /api/asset/{symbol}[?ai=true]
Headers: Authorization: Bearer <access_token>
→ AssetSnapshot JSON (AI fields included only when ai=true and AI_PROVIDER is configured)
```

### market-data (internal)

```
GET /health
→ {"status": "ok", "service": "market-data"}

GET /market/{symbol}[?ai=true]
→ AssetSnapshot JSON (AI fields included only when ai=true and AI_PROVIDER is configured)
```

`symbol` can be a ticker (`BTC`, `ETH`, `SOL`, `DOGE`, `ADA`) or a CoinGecko ID (`bitcoin`, `ethereum`, …).

### AssetSnapshot schema

```json
{
  "symbol": "BTC",
  "name": "Btc",
  "price_usd": 67432.10,
  "change_24h_pct": 2.34,
  "market_cap_usd": 1327000000000,
  "source": "coingecko",
  "last_updated": "2025-01-15T12:00:00+00:00",
  "sentiment": "bullish",
  "ai_summary": "Bitcoin shows strong momentum...",
  "ai_disclaimer": "AI-generated summary — not financial advice."
}
```

The `sentiment`, `ai_summary`, and `ai_disclaimer` fields are `null` when `AI_PROVIDER=none`.

## Example curl Requests

### Get a token from Keycloak

```bash
TOKEN=$(curl -s -X POST \
  http://localhost:8080/realms/market-insights/protocol/openid-connect/token \
  -d grant_type=password \
  -d client_id=frontend \
  -d username=testuser \
  -d password=testpass \
  | python3 -c "import sys,json; print(json.load(sys.stdin)['access_token'])")
```

### Fetch market data via the gateway

```bash
# Known ticker
curl -H "Authorization: Bearer $TOKEN" http://localhost:8000/api/asset/BTC

# CoinGecko native ID also works
curl -H "Authorization: Bearer $TOKEN" http://localhost:8000/api/asset/ethereum

# Unknown symbol → 404
curl -H "Authorization: Bearer $TOKEN" http://localhost:8000/api/asset/notarealcoin
```

### Direct market-data service (no auth)

```bash
curl http://localhost:8001/market/SOL
curl http://localhost:8001/health
```

## Local Development (without Docker)

```bash
# market-data
cd market-data
pip install -r requirements.txt
uvicorn app.main:app --port 8001 --reload

# api_server (in a separate terminal)
cd api_server
pip install -r requirements.txt
uvicorn app.main:app --port 8000 --reload

# frontend (in a separate terminal)
cd frontend
npm install
npm run dev
```

Set `KEYCLOAK_ISSUER`, `KEYCLOAK_JWKS_URL`, and `PRICING_ENGINE_URL` in your shell or a local `.env` file before starting api_server. The defaults in `config.py` point to the Docker network names, so override them for local runs:

```bash
export KEYCLOAK_ISSUER=http://localhost:8080/realms/market-insights
export KEYCLOAK_JWKS_URL=http://localhost:8080/realms/market-insights/protocol/openid-connect/certs
export PRICING_ENGINE_URL=http://localhost:8001
```
