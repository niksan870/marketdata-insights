import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuth } from 'react-oidc-context'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

type WatchlistItem = { symbol: string; coingecko_id: string | null }
type WatchlistResponse = {
  items: WatchlistItem[]
  count: number
  limit: number
}

export function useWatchlist() {
  const auth = useAuth()
  const queryClient = useQueryClient()
  const token = auth.user?.access_token

  const headers = { Authorization: `Bearer ${token}` }

  const { data, isLoading } = useQuery<WatchlistResponse>({
    queryKey: ['watchlist'],
    queryFn: async () => {
      const resp = await fetch(`${API_URL}/api/watchlist`, { headers })
      if (!resp.ok) throw new Error('Failed to fetch watchlist')
      return resp.json()
    },
    enabled: !!token,
  })

  const addAsset = useMutation({
    mutationFn: async ({ symbol, coingeckoId }: { symbol: string; coingeckoId: string }) => {
      const resp = await fetch(`${API_URL}/api/watchlist/${symbol}?coingecko_id=${encodeURIComponent(coingeckoId)}`, {
        method: 'POST',
        headers,
      })
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({ detail: 'Request failed' }))
        throw new Error(body.detail || `Error ${resp.status}`)
      }
      return resp.json()
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['watchlist'] }),
  })

  const removeAsset = useMutation({
    mutationFn: async (coingeckoId: string) => {
      const resp = await fetch(`${API_URL}/api/watchlist/${encodeURIComponent(coingeckoId)}`, {
        method: 'DELETE',
        headers,
      })
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({ detail: 'Request failed' }))
        throw new Error(body.detail || `Error ${resp.status}`)
      }
      return resp.json()
    },
    onMutate: async (coingeckoId) => {
      await queryClient.cancelQueries({ queryKey: ['watchlist'] })
      const previous = queryClient.getQueryData<WatchlistResponse>(['watchlist'])
      if (previous) {
        queryClient.setQueryData<WatchlistResponse>(['watchlist'], {
          ...previous,
          items: previous.items.filter((item) => item.coingecko_id !== coingeckoId),
          count: previous.count - 1,
        })
      }
      return { previous }
    },
    onError: (_err, _id, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['watchlist'], context.previous)
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['watchlist'] }),
  })

  return {
    watchlist: data?.items ?? [],
    count: data?.count ?? 0,
    limit: data?.limit ?? 3,
    isLoading,
    isFull: (data?.count ?? 0) >= (data?.limit ?? 3),
    addAsset,
    removeAsset,
  }
}
