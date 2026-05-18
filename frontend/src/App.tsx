import { useAuth } from 'react-oidc-context'
import LoginPage from './pages/LoginPage'
import SearchPage from './pages/SearchPage'

export default function App() {
  const auth = useAuth()

  if (auth.isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-slate-400 text-lg">Loading...</p>
      </div>
    )
  }

  if (auth.error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4">
        <p className="text-red-400 text-lg">Auth error: {auth.error.message}</p>
        <button
          onClick={async () => {
            await auth.removeUser()
            await auth.signinRedirect()
          }}
          className="px-6 py-2 bg-cyan-600 hover:bg-cyan-500 text-white font-medium rounded-lg transition-colors cursor-pointer"
        >
          Sign in again
        </button>
      </div>
    )
  }

  if (!auth.isAuthenticated) {
    return <LoginPage />
  }

  return <SearchPage />
}
