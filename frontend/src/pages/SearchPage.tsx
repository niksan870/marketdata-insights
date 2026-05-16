import { useState } from 'react'
import { useAuth } from 'react-oidc-context'
import { useForm } from 'react-hook-form'
import { useQuery } from '@tanstack/react-query'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

type FormValues = { symbol: string }

export default function SearchPage() {
  const auth = useAuth()
  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>()
  const [symbol, setSymbol] = useState<string | null>(null)

  const { data, isLoading, error, isFetching } = useQuery({
    queryKey: ['market', symbol],
    queryFn: async () => {
      const resp = await fetch(`${API_URL}/api/market/${symbol}`, {
        headers: { Authorization: `Bearer ${auth.user?.access_token}` },
      })
      if (!resp.ok) {
        const text = await resp.text()
        throw new Error(`${resp.status}: ${text}`)
      }
      return resp.json()
    },
    enabled: !!symbol,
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
          placeholder="Enter symbol (BTC, ETH, AAPL, TSLA...)"
          style={{ flex: 1, padding: '0.5rem', fontSize: '1rem' }}
        />
        <button type="submit" style={{ padding: '0.5rem 1rem' }}>
          Search
        </button>
      </form>

      {errors.symbol && <p style={{ color: 'red' }}>{errors.symbol.message}</p>}

      {(isLoading || isFetching) && <p>Loading...</p>}

      {error && (
        <p style={{ color: 'red' }}>Error: {String(error)}</p>
      )}

      {data && !isFetching && (
        <pre style={{ background: '#f5f5f5', padding: '1rem', borderRadius: '4px', overflow: 'auto' }}>
          {JSON.stringify(data, null, 2)}
        </pre>
      )}
    </div>
  )
}
