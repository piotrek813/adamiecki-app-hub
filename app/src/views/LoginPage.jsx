import { useState } from 'react'
import { AlertCircle, Eye, EyeOff, Factory, Lock, LogIn, Mail } from 'lucide-react'
import { useAuth } from '../state/AuthContext'

export default function LoginPage() {
  const { login, error } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [localError, setLocalError] = useState(null)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setLocalError(null)
    try {
      await login(email.trim(), password)
    } catch (err) {
      setLocalError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const message = localError || error

  return (
    <div className="df-mosaic flex min-h-full items-center justify-center bg-[#f5f5f7] px-4 py-8">
      <div className="app-card w-full max-w-[420px] p-6">
        <div className="mb-5 flex items-center gap-3">
          <img
            src="https://cdn.mosaic.danfoss.com/npm/assets@latest/dist/logos/danfoss.svg"
            alt="Danfoss"
            style={{ height: 26, width: 'auto' }}
          />
          <div className="h-7 w-px bg-[#dedfe3]" />
          <div>
            <p className="!m-0 text-[15px] font-bold leading-tight text-[#1f1f23]">Line Scheduling Studio</p>
            <p className="!m-0 text-[11.5px] leading-tight text-[#60606c]">Production planning &amp; line control</p>
          </div>
        </div>

        <h1 className="!m-0 !text-[20px] !font-bold !leading-tight text-[#1f1f23]">Sign in to continue</h1>
        <p className="!m-0 mt-1 text-[12.5px] text-[#60606c]">
          Use your work email and password. Access to planning, line setup and operator reporting depends on your role.
        </p>

        <form onSubmit={submit} className="mt-5 space-y-3">
          <label className="block">
            <span className="app-label">Email</span>
            <div className="relative">
              <Mail size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#a7a8b1]" />
              <input
                type="email"
                autoComplete="username"
                required
                className="app-input !pl-9"
                placeholder="name@danfoss.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </label>
          <label className="block">
            <span className="app-label">Password</span>
            <div className="relative">
              <Lock size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#a7a8b1]" />
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                className="app-input !pl-9 !pr-10"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-[6px] p-1 text-[#60606c] hover:bg-[#f5f5f7]"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </label>

          {message && (
            <p className="!m-0 flex items-center gap-1.5 rounded-[8px] bg-[#fdebec] px-3 py-2 text-[12px] font-semibold text-[#630304]">
              <AlertCircle size={13} /> {message}
            </p>
          )}

          <button type="submit" className="app-btn app-btn-primary w-full" disabled={busy}>
            <LogIn size={14} /> {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <p className="!m-0 mt-4 text-[11px] text-[#60606c]">
          No access yet? Ask a production administrator to create an account for you.
        </p>
        <p className="!m-0 mt-3 flex items-center gap-1.5 text-[10.5px] text-[#a7a8b1]">
          <Factory size={11} /> Sessions expire after 12 hours. Passwords are stored as PBKDF2-SHA256 hashes.
        </p>
      </div>
    </div>
  )
}
