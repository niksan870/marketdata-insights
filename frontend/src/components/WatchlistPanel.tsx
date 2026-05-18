import { useQuery } from '@tanstack/react-query'
import { useAuth } from 'react-oidc-context'
import AssetCard from './AssetCard'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

type WatchlistItem = { symbol: string; coingecko_id: string | null }
type Props = {
  watchlist: WatchlistItem[]
  onRemove: (coingeckoId: string) => void
}

function WatchlistEntry({ item, onRemove }: { item: WatchlistItem; onRemove: () => void }) {
  const auth = useAuth()

  const { data } = useQuery({
    queryKey: ['market', item.coingecko_id || item.symbol],
    queryFn: async () => {
      const idParam = item.coingecko_id ? `?id=${encodeURIComponent(item.coingecko_id)}` : ''
      const resp = await fetch(`${API_URL}/api/asset/${item.symbol}${idParam}`, {
        headers: { Authorization: `Bearer ${auth.user?.access_token}` },
      })
      if (!resp.ok) throw new Error('Failed to fetch')
      return resp.json()
    },
    refetchInterval: 60_000,
  })

  if (!data) return <div style={{ border: '1px solid #e5e7eb', borderRadius: '8px', padding: '1rem' }}>Loading {item.symbol}...</div>

  return <AssetCard data={data} onRemove={onRemove} />
}

export default function WatchlistPanel({ watchlist, onRemove }: Props) {
  if (watchlist.length === 0) {
    return (
      <p style={{ color: '#6b7280', fontStyle: 'italic', marginBottom: '1.5rem' }}>
        No assets in your watchlist. Search for a symbol to get started.
      </p>
    )
  }

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
      gap: '1rem',
      marginBottom: '1.5rem',
    }}>
      {watchlist.map((item) => (
        <WatchlistEntry
          key={item.coingecko_id || item.symbol}
          item={item}
          onRemove={() => onRemove(item.coingecko_id || item.symbol)}
        />
      ))}
    </div>
  )
}
