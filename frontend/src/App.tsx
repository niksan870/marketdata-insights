import { useAuth } from 'react-oidc-context'
import LoginPage from './pages/LoginPage'
import SearchPage from './pages/SearchPage'

export default function App() {
  const auth = useAuth()

  if (auth.isLoading) {
    return <div style={{ padding: '2rem' }}>Loading...</div>
  }

  if (auth.error) {
    return <div style={{ padding: '2rem' }}>Auth error: {auth.error.message}</div>
  }

  if (!auth.isAuthenticated) {
    return <LoginPage />
  }

  return <SearchPage />
}
