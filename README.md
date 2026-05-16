# Market Insights

Full-stack market data platform: React frontend, FastAPI gateway (service-a), FastAPI pricing engine (service-b), Keycloak OIDC.

## Stack

| Component      | Tech                          | Port |
|----------------|-------------------------------|------|
| Keycloak       | quay.io/keycloak/keycloak:24  | 8080 |
| service-a      | FastAPI (api_server / gateway)| 8000 |
| service-b      | FastAPI (pricing_engine)      | 8001 |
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
- `KEYCLOAK_JWKS_URL` — internal Keycloak URL (service-a fetches JWKS over Docker network)
- `PRICING_ENGINE_URL` — internal service-b URL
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
  │  GET /api/market/{symbol}   Bearer <token>
  ▼
service-a :8000  (validates JWT, proxies request)
  │  GET /pricing/{symbol}      internal
  ▼
service-b :8001  (fetches + normalizes market data)
```

## API

### service-a

```
GET /health
GET /api/market/{symbol}   # requires Authorization: Bearer <token>
```

### service-b (internal)

```
GET /health
GET /pricing/{symbol}
```

## Local Development (without Docker)

```bash
# service-b
cd service-b && pip install -r requirements.txt
uvicorn app.main:app --port 8001 --reload

# service-a
cd service-a && pip install -r requirements.txt
uvicorn app.main:app --port 8000 --reload

# frontend
cd frontend && npm install && npm run dev
```

Set environment variables in your shell or a local `.env` file before running.
