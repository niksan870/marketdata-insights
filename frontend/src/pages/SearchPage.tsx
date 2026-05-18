import { useState, useRef, useEffect } from 'react'
import { useAuth } from 'react-oidc-context'
import { useQuery } from '@tanstack/react-query'
import { useWatchlist } from '../hooks/useWatchlist'
import { useSuggest } from '../hooks/useSuggest'
import WatchlistPanel from '../components/WatchlistPanel'
import AssetCard from '../components/AssetCard'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

type SelectedCoin = { symbol: string; coingeckoId: string }

export default function SearchPage() {
  const auth = useAuth()
  const [selected, setSelected] = useState<SelectedCoin | null>(null)
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const { watchlist, isFull, count, limit, addAsset, removeAsset } = useWatchlist()
  const { query, setQuery, results, isLoading: suggestLoading, clearResults } = useSuggest()
  const wrapperRef = useRef<HTMLDivElement>(null)

  // Close dropdown on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  const { data, isFetching, error } = useQuery({
    queryKey: ['market', selected?.coingeckoId],
    queryFn: async () => {
      const idParam = selected?.coingeckoId ? `?id=${encodeURIComponent(selected.coingeckoId)}` : ''
      const resp = await fetch(`${API_URL}/api/asset/${selected!.symbol}${idParam}`, {
        headers: { Authorization: `Bearer ${auth.user?.access_token}` },
      })
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({ detail: `Error ${resp.status}` }))
        throw new Error(body.detail || `${resp.status}`)
      }
      return resp.json()
    },
    enabled: !!selected,
    retry: false,
  })

  const selectCoin = (symbol: string, coingeckoId: string) => {
    setSelected({ symbol: symbol.toUpperCase(), coingeckoId })
    setQuery('')
    clearResults()
    setDropdownOpen(false)
  }

  const addFromDropdown = (symbol: string, coingeckoId: string) => {
    addAsset.mutate({ symbol: symbol.toUpperCase(), coingeckoId })
  }

  const alreadyInWatchlist = selected
    ? watchlist.some((item) => item.coingecko_id === selected.coingeckoId)
    : false

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-slate-900/80 backdrop-blur border-b border-slate-800">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <h1 className="text-xl font-bold text-white tracking-tight">Market Insights</h1>
          <button
            onClick={() => auth.signoutRedirect()}
            className="text-sm text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8">
        {/* Watchlist header */}
        <h2 className="text-lg font-semibold text-slate-200 mb-3 flex items-center gap-2">
          Watchlist
          <span className="text-xs font-medium bg-slate-700 text-slate-300 px-2 py-0.5 rounded-full">
            {count}/{limit}
          </span>
        </h2>

        <WatchlistPanel
          watchlist={watchlist}
          onRemove={(coingeckoId) => removeAsset.mutate(coingeckoId)}
        />

        {isFull && (
          <div className="mb-4 px-4 py-3 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400 text-sm">
            Watchlist full ({count}/{limit}). Remove an asset to search for more.
          </div>
        )}

        {/* Typeahead search */}
        <div ref={wrapperRef} className="relative mb-6">
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setDropdownOpen(true)
            }}
            onFocus={() => results.length > 0 && setDropdownOpen(true)}
            placeholder="Search coins (e.g. eth, bitcoin, shib...)"
            disabled={isFull}
            className="w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-lg text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 transition-colors disabled:opacity-40"
          />

          {dropdownOpen && (results.length > 0 || suggestLoading) && (
            <div className="absolute top-full left-0 right-0 bg-slate-800 border border-slate-700 border-t-0 rounded-b-lg max-h-72 overflow-y-auto z-10 shadow-xl shadow-black/30">
              {suggestLoading && results.length === 0 && (
                <div className="px-4 py-3 text-slate-500">Searching...</div>
              )}
              {results.map((coin) => {
                const sym = coin.symbol.toUpperCase()
                const inWatchlist = watchlist.some((item) => item.coingecko_id === coin.id)
                return (
                  <div
                    key={coin.id}
                    className="flex items-center justify-between px-4 py-2.5 cursor-pointer border-b border-slate-700/50 hover:bg-slate-700/50 transition-colors"
                  >
                    <div
                      onClick={() => selectCoin(coin.symbol, coin.id)}
                      className="flex-1 flex items-center gap-3"
                    >
                      <span className="font-semibold text-white min-w-[60px]">{sym}</span>
                      <span className="text-slate-400 text-sm">{coin.name}</span>
                    </div>
                    {!inWatchlist && !isFull && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          addFromDropdown(coin.symbol, coin.id)
                        }}
                        className="text-xs font-medium text-cyan-400 border border-cyan-500/30 rounded px-2 py-1 hover:bg-cyan-500/10 transition-colors cursor-pointer shrink-0"
                        title="Add to Watchlist"
                      >
                        + Add
                      </button>
                    )}
                    {inWatchlist && (
                      <span className="text-xs text-slate-500 shrink-0">In watchlist</span>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {addAsset.isError && (
          <div className="mb-4 px-4 py-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
            {addAsset.error?.message || 'Failed to add asset'}
          </div>
        )}

        {isFetching && <p className="text-slate-400">Loading...</p>}

        {error && (
          <div className="mb-4 px-4 py-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
            Error: {error.message}
          </div>
        )}

        {data && !isFetching && (
          <>
            <AssetCard
              data={data}
              onRemove={() => setSelected(null)}
              showAdd={!alreadyInWatchlist && !isFull}
              onAdd={() => selected && addAsset.mutate({ symbol: selected.symbol, coingeckoId: selected.coingeckoId })}
              isAdding={addAsset.isPending}
            />
          </>
        )}
      </main>
    </div>
  )
}
