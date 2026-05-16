import { useAuth } from 'react-oidc-context'

export default function LoginPage() {
  const auth = useAuth()

  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
      <div style={{ textAlign: 'center' }}>
        <h1>Market Insights</h1>
        <p>Sign in to search for market data.</p>
        <button onClick={() => auth.signinRedirect()} style={{ padding: '0.5rem 1.5rem', fontSize: '1rem' }}>
          Sign In
        </button>
      </div>
    </div>
  )
}
