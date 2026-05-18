import { useState, useEffect, useRef } from 'react'
import { useAuth } from 'react-oidc-context'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

type Suggestion = {
  id: string
  symbol: string
  name: string
}

export function useSuggest() {
  const auth = useAuth()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Suggestion[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout>>()
  const abortRef = useRef<AbortController>()

  useEffect(() => {
    if (query.length < 2) {
      setResults([])
      return
    }

    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(async () => {
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller

      setIsLoading(true)
      try {
        const resp = await fetch(
          `${API_URL}/api/suggest?q=${encodeURIComponent(query)}`,
          {
            headers: { Authorization: `Bearer ${auth.user?.access_token}` },
            signal: controller.signal,
          }
        )
        if (!resp.ok) throw new Error('suggest failed')
        const data: Suggestion[] = await resp.json()
        if (!controller.signal.aborted) {
          setResults(data)
        }
      } catch (e: any) {
        if (e.name !== 'AbortError') {
          setResults([])
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    }, 300)

    return () => {
      clearTimeout(timerRef.current)
      abortRef.current?.abort()
    }
  }, [query, auth.user?.access_token])

  return { query, setQuery, results, isLoading, clearResults: () => setResults([]) }
}
