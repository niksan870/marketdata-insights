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
    <div style={{ padding: '2rem', maxWidth: '800px', margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <h1 style={{ margin: 0 }}>Market Insights</h1>
        <button onClick={async () => {
          await auth.removeUser()
          window.location.href = `${import.meta.env.VITE_KEYCLOAK_URL}/realms/${import.meta.env.VITE_KEYCLOAK_REALM}/protocol/openid-connect/logout?post_logout_redirect_uri=${encodeURIComponent(window.location.origin)}&client_id=${import.meta.env.VITE_KEYCLOAK_CLIENT_ID}`
        }}>Sign Out</button>
      </div>

      <h2 style={{ fontSize: '1.1rem', marginBottom: '0.75rem' }}>
        Watchlist ({count}/{limit})
      </h2>

      <WatchlistPanel
        watchlist={watchlist}
        onRemove={(coingeckoId) => removeAsset.mutate(coingeckoId)}
      />

      {isFull && (
        <p style={{ color: '#b45309', background: '#fef3c7', padding: '0.5rem 0.75rem', borderRadius: '4px', marginBottom: '1rem' }}>
          Watchlist full ({count}/{limit}). Remove an asset to search for more.
        </p>
      )}

      {/* Typeahead search */}
      <div ref={wrapperRef} style={{ position: 'relative', marginBottom: '1.5rem' }}>
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setDropdownOpen(true)
          }}
          onFocus={() => results.length > 0 && setDropdownOpen(true)}
          placeholder="Search coins (e.g. eth, bitcoin, shib...)"
          disabled={isFull}
          style={{
            width: '100%',
            padding: '0.5rem',
            fontSize: '1rem',
            opacity: isFull ? 0.5 : 1,
            boxSizing: 'border-box',
          }}
        />

        {dropdownOpen && (results.length > 0 || suggestLoading) && (
          <div style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            background: '#fff',
            border: '1px solid #e5e7eb',
            borderTop: 'none',
            borderRadius: '0 0 8px 8px',
            maxHeight: '300px',
            overflowY: 'auto',
            zIndex: 10,
            boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
          }}>
            {suggestLoading && results.length === 0 && (
              <div style={{ padding: '0.75rem', color: '#6b7280' }}>Searching...</div>
            )}
            {results.map((coin) => {
              const sym = coin.symbol.toUpperCase()
              const inWatchlist = watchlist.some((item) => item.coingecko_id === coin.id)
              return (
                <div
                  key={coin.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.5rem 0.75rem',
                    cursor: 'pointer',
                    borderBottom: '1px solid #f3f4f6',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = '#f9fafb')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = '')}
                >
                  <div
                    onClick={() => selectCoin(coin.symbol, coin.id)}
                    style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                  >
                    <span style={{ fontWeight: 600, minWidth: '60px' }}>{sym}</span>
                    <span style={{ color: '#6b7280', fontSize: '0.9rem' }}>{coin.name}</span>
                  </div>
                  {!inWatchlist && !isFull && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        addFromDropdown(coin.symbol, coin.id)
                      }}
                      style={{
                        background: 'none',
                        border: '1px solid #d1d5db',
                        borderRadius: '4px',
                        padding: '0.2rem 0.5rem',
                        cursor: 'pointer',
                        fontSize: '0.85rem',
                        color: '#2563eb',
                        flexShrink: 0,
                      }}
                      title="Add to Watchlist"
                    >
                      + Add
                    </button>
                  )}
                  {inWatchlist && (
                    <span style={{ color: '#9ca3af', fontSize: '0.8rem', flexShrink: 0 }}>
                      In watchlist
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {addAsset.isError && (
        <p style={{ color: '#dc2626', background: '#fef2f2', padding: '0.5rem 0.75rem',
                    borderRadius: '4px', marginBottom: '1rem' }}>
          {addAsset.error?.message || 'Failed to add asset'}
        </p>
      )}

      {isFetching && <p>Loading...</p>}

      {error && (
        <p style={{ color: 'red' }}>Error: {error.message}</p>
      )}

      {data && !isFetching && (
        <AssetCard
          data={data}
          onRemove={() => setSelected(null)}
          showAdd={!alreadyInWatchlist && !isFull}
          onAdd={() => selected && addAsset.mutate({ symbol: selected.symbol, coingeckoId: selected.coingeckoId })}
          isAdding={addAsset.isPending}
        />
      )}
    </div>
  )
}
