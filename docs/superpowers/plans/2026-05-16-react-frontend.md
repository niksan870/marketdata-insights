# React Frontend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wire the existing React scaffold into a working app — OIDC login via Keycloak, symbol search form, and a proper AssetCard display backed by the api_server gateway.

**Architecture:** The frontend is a Vite + React + TypeScript SPA. Auth is handled by `react-oidc-context` (wraps `oidc-client-ts`). Data fetching uses `@tanstack/react-query`. During development Vite proxies `/api` calls to `http://localhost:8000` so no CORS config is needed.

**Tech Stack:** React 18, TypeScript, Vite 5, react-oidc-context 3, @tanstack/react-query 5, react-hook-form 7

---

## Context

The scaffold (`main.tsx`, `App.tsx`, `auth/oidcConfig.ts`, `LoginPage.tsx`) is already correct and complete. Three things are broken/missing:

1. `vite.config.ts` — no `/api` proxy, so dev fetch calls fail with CORS
2. `SearchPage.tsx` — calls stale `/api/market/` endpoint (should be `/api/asset/`), hardcodes `VITE_API_URL` instead of using proxy, and doesn't gate the query on `!!user`
3. No proper `AssetCard` component — data is dumped as raw JSON

## File Map

| File | Action | Responsibility |
|------|--------|----------------|
| `frontend/vite.config.ts` | Modify | Add `/api` proxy to `http://localhost:8000` |
| `frontend/src/components/AssetCard.tsx` | Create | Display `AssetSnapshot` fields with loading/error/empty states |
| `frontend/src/pages/SearchPage.tsx` | Modify | Fix endpoint, remove hardcoded URL, add `!!user` guard, use `AssetCard` |

---

## Task 1: Add Vite proxy

**Files:**
- Modify: `frontend/vite.config.ts`

- [ ] **Step 1: Replace vite.config.ts**

```ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
})
```

- [ ] **Step 2: Commit**

```bash
git add frontend/vite.config.ts
git commit -m "feat: add vite proxy for /api to api_server"
```

---

## Task 2: Create AssetCard component

**Files:**
- Create: `frontend/src/components/AssetCard.tsx`

The `AssetSnapshot` shape returned by `GET /api/asset/{symbol}`:
```ts
{
  symbol: string
  name: string
  price_usd: number
  change_24h_pct: number
  market_cap_usd: number | null
  source: string
  last_updated: string
}
```

- [ ] **Step 1: Create `frontend/src/components/AssetCard.tsx`**

```tsx
type AssetSnapshot = {
  symbol: string
  name: string
  price_usd: number
  change_24h_pct: number
  market_cap_usd: number | null
  source: string
  last_updated: string
}

type Props = {
  data?: AssetSnapshot
  isLoading: boolean
  error?: Error | null
}

export default function AssetCard({ data, isLoading, error }: Props) {
  if (isLoading) return <p>Loading...</p>

  if (error) return <p style={{ color: 'red' }}>Error: {error.message}</p>

  if (!data) return null

  const change = data.change_24h_pct
  const changeColor = change >= 0 ? 'green' : 'red'
  const changeSign = change >= 0 ? '+' : ''

  return (
    <div style={{ border: '1px solid #ddd', borderRadius: '8px', padding: '1.5rem', marginTop: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <h2 style={{ margin: 0 }}>{data.symbol}</h2>
        <span style={{ fontSize: '0.85rem', color: '#888' }}>via {data.source}</span>
      </div>
      <p style={{ fontSize: '2rem', fontWeight: 'bold', margin: '0.5rem 0' }}>
        ${data.price_usd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
      </p>
      <p style={{ color: changeColor, margin: '0.25rem 0' }}>
        {changeSign}{change.toFixed(2)}% (24h)
      </p>
      {data.market_cap_usd != null && (
        <p style={{ color: '#555', margin: '0.25rem 0' }}>
          Market cap: ${(data.market_cap_usd / 1e9).toFixed(2)}B
        </p>
      )}
      <p style={{ fontSize: '0.75rem', color: '#aaa', marginTop: '0.75rem' }}>
        Updated: {new Date(data.last_updated).toLocaleString()}
      </p>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/components/AssetCard.tsx
git commit -m "feat: add AssetCard component with snapshot display"
```

---

## Task 3: Fix SearchPage

**Files:**
- Modify: `frontend/src/pages/SearchPage.tsx`

Changes:
- Remove `API_URL` constant (use relative `/api/asset/...` via proxy)
- Fix query key `'market'` → `'asset'`
- Fix endpoint `/api/market/` → `/api/asset/`
- Add `!!auth.user` to `enabled`
- Replace raw `<pre>` JSON dump with `<AssetCard>`

- [ ] **Step 1: Replace SearchPage.tsx**

```tsx
import { useState } from 'react'
import { useAuth } from 'react-oidc-context'
import { useForm } from 'react-hook-form'
import { useQuery } from '@tanstack/react-query'
import AssetCard from '../components/AssetCard'

type FormValues = { symbol: string }

export default function SearchPage() {
  const auth = useAuth()
  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>()
  const [symbol, setSymbol] = useState<string | null>(null)

  const { data, isLoading, error, isFetching } = useQuery({
    queryKey: ['asset', symbol],
    queryFn: async () => {
      const resp = await fetch(`/api/asset/${symbol}`, {
        headers: { Authorization: `Bearer ${auth.user?.access_token}` },
      })
      if (!resp.ok) {
        const text = await resp.text()
        throw new Error(`${resp.status}: ${text}`)
      }
      return resp.json()
    },
    enabled: !!symbol && !!auth.user,
    retry: false,
  })

  const onSubmit = ({ symbol }: FormValues) => setSymbol(symbol.toUpperCase())

  return (
    <div style={{ padding: '2rem', maxWidth: '800px', margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <h1 style={{ margin: 0 }}>Market Insights</h1>
        <button onClick={() => auth.signoutRedirect()}>Sign Out</button>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem' }}>
        <input
          {...register('symbol', { required: 'Symbol is required' })}
          placeholder="Enter symbol (BTC, ETH, SOL...)"
          style={{ flex: 1, padding: '0.5rem', fontSize: '1rem' }}
        />
        <button type="submit" style={{ padding: '0.5rem 1rem' }}>
          Search
        </button>
      </form>

      {errors.symbol && <p style={{ color: 'red' }}>{errors.symbol.message}</p>}

      <AssetCard data={data} isLoading={isLoading || isFetching} error={error as Error | null} />
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/pages/SearchPage.tsx
git commit -m "feat: react frontend with OIDC login and asset search"
```

---

## Verification

```bash
# Install deps (if not already done)
cd frontend && npm install

# Start Keycloak + api_server + market-data first (or use docker compose)
docker compose up keycloak market-data api_server -d

# Run dev server
npm run dev

# Open http://localhost:5173
# 1. Should see LoginPage with "Sign In" button
# 2. Click Sign In → redirects to Keycloak
# 3. Log in as testuser / testpass → redirected back
# 4. Type "BTC" and click Search
# 5. AssetCard should show price, 24h change, market cap from CoinGecko
# 6. Type "notarealcoin" → error message shown
# 7. Click Sign Out → back to LoginPage

# TypeScript check
npx tsc --noEmit
```
