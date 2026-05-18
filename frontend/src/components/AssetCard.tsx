type AssetData = {
  symbol?: string
  name?: string
  price_usd?: number
  change_24h_pct?: number
  market_cap_usd?: number
  sentiment?: 'bullish' | 'bearish' | 'neutral' | null
  ai_summary?: string | null
  ai_disclaimer?: string | null
}

type Props = {
  data: AssetData
  onRemove?: () => void
  onAdd?: () => void
  showAdd?: boolean
  isAdding?: boolean
}

export default function AssetCard({ data, onRemove, onAdd, showAdd, isAdding }: Props) {
  const isPositive = (data.change_24h_pct ?? 0) >= 0
  const changeSign = isPositive ? '+' : ''

  return (
    <div className="relative bg-slate-800 border border-slate-700 rounded-xl p-5 hover:border-slate-600 transition-colors">
      {onRemove && (
        <button
          onClick={onRemove}
          className="absolute top-3 right-3 text-slate-500 hover:text-white transition-colors text-lg leading-none cursor-pointer"
          title="Remove from watchlist"
        >
          &times;
        </button>
      )}

      <div className="font-bold text-lg text-white mb-0.5">
        {data.name ?? data.symbol}
      </div>

      {data.symbol && (
        <div className="text-slate-500 text-sm mb-2">
          {data.symbol}
        </div>
      )}

      {data.price_usd != null && (
        <div className="text-2xl font-semibold text-white mb-1">
          ${data.price_usd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 6 })}
        </div>
      )}

      {data.change_24h_pct != null && (
        <span className={`inline-block text-sm font-medium px-2 py-0.5 rounded mb-2 ${
          isPositive
            ? 'bg-emerald-500/10 text-emerald-400'
            : 'bg-red-500/10 text-red-400'
        }`}>
          {changeSign}{data.change_24h_pct.toFixed(2)}% (24h)
        </span>
      )}

      {data.market_cap_usd != null && data.market_cap_usd > 0 && (
        <div className="text-sm text-slate-400">
          Market cap: ${data.market_cap_usd.toLocaleString(undefined, { notation: 'compact', maximumFractionDigits: 2 })}
        </div>
      )}

      {showAdd && onAdd && (
        <button
          onClick={onAdd}
          disabled={isAdding}
          className="mt-4 px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          {isAdding ? 'Adding...' : 'Add to Watchlist'}
        </button>
      )}

      {data.ai_summary && (
        <div className="mt-4 border-t border-slate-700 pt-4">
          <div className="flex items-center gap-2 mb-2">
            <span className="font-semibold text-slate-200">AI Outlook</span>
            {data.sentiment && (
              <span className={`text-xs font-semibold px-2 py-0.5 rounded-full text-white ${
                data.sentiment === 'bullish' ? 'bg-emerald-600'
                : data.sentiment === 'bearish' ? 'bg-red-600'
                : 'bg-slate-500'
              }`}>
                {data.sentiment.toUpperCase()}
              </span>
            )}
          </div>
          <p className="text-slate-300 text-sm leading-relaxed mb-2">{data.ai_summary}</p>
          {data.ai_disclaimer && (
            <p className="text-xs text-slate-500 italic">{data.ai_disclaimer}</p>
          )}
        </div>
      )}
    </div>
  )
}
