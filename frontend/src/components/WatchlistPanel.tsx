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
      const params = new URLSearchParams()
      if (item.coingecko_id) params.set('id', item.coingecko_id)
      params.set('ai', 'true')
      const resp = await fetch(`${API_URL}/api/asset/${item.symbol}?${params}`, {
        headers: { Authorization: `Bearer ${auth.user?.access_token}` },
      })
      if (!resp.ok) throw new Error('Failed to fetch')
      return resp.json()
    },
    refetchInterval: 60_000,
  })

  if (!data) {
    return (
      <div className="bg-slate-800 border border-slate-700 rounded-xl p-5 animate-pulse">
        <div className="h-4 bg-slate-700 rounded w-24 mb-3"></div>
        <div className="h-6 bg-slate-700 rounded w-32 mb-2"></div>
        <div className="h-4 bg-slate-700 rounded w-20"></div>
      </div>
    )
  }

  return <AssetCard data={data} onRemove={onRemove} />
}

export default function WatchlistPanel({ watchlist, onRemove }: Props) {
  if (watchlist.length === 0) {
    return (
      <p className="text-slate-500 italic mb-6">
        No assets in your watchlist. Search for a symbol to get started.
      </p>
    )
  }

  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4 mb-6">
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
