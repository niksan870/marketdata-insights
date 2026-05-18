type AssetData = {
  symbol?: string
  name?: string
  price_usd?: number
  change_24h_pct?: number
  market_cap_usd?: number
}

type Props = {
  data: AssetData
  onRemove?: () => void
  onAdd?: () => void
  showAdd?: boolean
  isAdding?: boolean
}

export default function AssetCard({ data, onRemove, onAdd, showAdd, isAdding }: Props) {
  const changeColor = (data.change_24h_pct ?? 0) >= 0 ? '#16a34a' : '#dc2626'
  const changeSign = (data.change_24h_pct ?? 0) >= 0 ? '+' : ''

  return (
    <div style={{
      border: '1px solid #e5e7eb',
      borderRadius: '8px',
      padding: '1rem',
      position: 'relative',
      background: '#fff',
    }}>
      {onRemove && (
        <button
          onClick={onRemove}
          style={{
            position: 'absolute', top: '0.5rem', right: '0.5rem',
            background: 'none', border: 'none', cursor: 'pointer',
            fontSize: '1.1rem', color: '#9ca3af',
          }}
          title="Remove from watchlist"
        >
          X
        </button>
      )}

      <div style={{ fontWeight: 'bold', fontSize: '1.1rem', marginBottom: '0.25rem' }}>
        {data.name ?? data.symbol}
      </div>

      {data.symbol && (
        <div style={{ color: '#6b7280', fontSize: '0.85rem', marginBottom: '0.5rem' }}>
          {data.symbol}
        </div>
      )}

      {data.price_usd != null && (
        <div style={{ fontSize: '1.25rem', fontWeight: '600', marginBottom: '0.25rem' }}>
          ${data.price_usd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 6 })}
        </div>
      )}

      {data.change_24h_pct != null && (
        <div style={{ color: changeColor, fontWeight: '500', marginBottom: '0.5rem' }}>
          {changeSign}{data.change_24h_pct.toFixed(2)}% (24h)
        </div>
      )}

      {data.market_cap_usd != null && data.market_cap_usd > 0 && (
        <div style={{ fontSize: '0.85rem', color: '#6b7280' }}>
          Market cap: ${data.market_cap_usd.toLocaleString(undefined, { notation: 'compact', maximumFractionDigits: 2 })}
        </div>
      )}

      {showAdd && onAdd && (
        <button
          onClick={onAdd}
          disabled={isAdding}
          style={{
            marginTop: '0.75rem', padding: '0.4rem 0.8rem',
            background: '#2563eb', color: '#fff', border: 'none',
            borderRadius: '4px', cursor: isAdding ? 'not-allowed' : 'pointer',
            opacity: isAdding ? 0.6 : 1,
          }}
        >
          {isAdding ? 'Adding...' : 'Add to Watchlist'}
        </button>
      )}
    </div>
  )
}
