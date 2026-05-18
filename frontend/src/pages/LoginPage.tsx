import { useAuth } from 'react-oidc-context'

export default function LoginPage() {
  const auth = useAuth()

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-slate-950 to-slate-900">
      <div className="text-center space-y-6">
        <h1 className="text-4xl font-bold text-white tracking-tight">
          Market Insights
        </h1>
        <p className="text-slate-400 text-lg">
          Real-time crypto market data at your fingertips.
        </p>
        <button
          onClick={() => auth.signinRedirect()}
          className="px-8 py-3 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold rounded-lg transition-colors cursor-pointer"
        >
          Sign In
        </button>
      </div>
    </div>
  )
}
