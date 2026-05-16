# Market Insights

Full-stack market data platform: React frontend, FastAPI gateway (api_server), FastAPI market-data service, Keycloak OIDC.

## Stack

| Component      | Tech                          | Port |
|----------------|-------------------------------|------|
| Keycloak       | quay.io/keycloak/keycloak:24  | 8080 |
| api_server     | FastAPI (gateway)             | 8000 |
| market-data    | FastAPI (market data)         | 8001 |
| frontend       | React + Vite                  | 5173 |

## Quick Start

```bash
cp .env.example .env
docker compose up --build
```

Open http://localhost:5173 and sign in with:
- **Username:** testuser
- **Password:** testpass

## Environment Variables

See `.env.example` for all variables. Copy to `.env` before running.

Key variables:
- `KEYCLOAK_ISSUER` — public Keycloak URL (used to validate JWT `iss` claim)
- `KEYCLOAK_JWKS_URL` — internal Keycloak URL (api_server fetches JWKS over Docker network)
- `PRICING_ENGINE_URL` — internal market-data URL
- `VITE_*` — frontend config, embedded by Vite at dev-server start

## Architecture

```
Browser
  │  Auth Code + PKCE
  ▼
Keycloak :8080
  │  JWT
  ▼
React Frontend :5173
  │  GET /api/asset/{symbol}   Bearer <token>
  ▼
api_server :8000  (validates JWT, proxies request)
  │  GET /market/{symbol}      internal
  ▼
market-data :8001  (fetches + normalizes market data)
```

## API

### api_server

```
GET /health
GET /api/asset/{symbol}   # requires Authorization: Bearer <token>
```

### market-data (internal)

```
GET /health
GET /market/{symbol}
```

## Local Development (without Docker)

```bash
# market-data
cd market-data && pip install -r requirements.txt
uvicorn app.main:app --port 8001 --reload

# api_server
cd api_server && pip install -r requirements.txt
uvicorn app.main:app --port 8000 --reload

# frontend
cd frontend && npm install && npm run dev
```

Set environment variables in your shell or a local `.env` file before running.
