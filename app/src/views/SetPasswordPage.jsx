import { useState } from 'react'
import { KeyRound, ShieldCheck } from 'lucide-react'
import { useAuth } from '../state/AuthContext'

// Shown when an administrator created the account with a temporary password.
export default function SetPasswordPage() {
  const { user, changePassword, logout } = useAuth()
  const [form, setForm] = useState({ next: '', confirm: '' })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    if (form.next.length < 8) {
      setError('Choose a password with at least 8 characters.')
      return
    }
    if (form.next !== form.confirm) {
      setError('The passwords do not match.')
      return
    }
    setBusy(true)
    try {
      await changePassword(null, form.next)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="df-mosaic flex min-h-full items-center justify-center bg-[#f5f5f7] px-4 py-8">
      <div className="app-card w-full max-w-[420px] p-6">
        <div className="mb-4 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#fdebec] text-[#b6000f]">
            <KeyRound size={16} />
          </span>
          <div>
            <p className="!m-0 text-[14px] font-bold text-[#1f1f23]">Set your password</p>
            <p className="!m-0 text-[11.5px] text-[#60606c]">{user?.email}</p>
          </div>
        </div>
        <p className="!m-0 text-[12px] text-[#60606c]">
          Your account was created with a temporary password. Choose a personal password to continue.
        </p>
        <form onSubmit={submit} className="mt-4 space-y-3">
          <input
            type="password"
            className="app-input"
            placeholder="New password (min. 8 characters)"
            autoComplete="new-password"
            value={form.next}
            onChange={(e) => setForm({ ...form, next: e.target.value })}
          />
          <input
            type="password"
            className="app-input"
            placeholder="Repeat new password"
            autoComplete="new-password"
            value={form.confirm}
            onChange={(e) => setForm({ ...form, confirm: e.target.value })}
          />
          {error && <p className="!m-0 rounded-[8px] bg-[#fdebec] px-3 py-2 text-[12px] font-semibold text-[#630304]">{error}</p>}
          <button type="submit" className="app-btn app-btn-primary w-full" disabled={busy}>
            <ShieldCheck size={14} /> {busy ? 'Saving…' : 'Save password'}
          </button>
          <button type="button" className="app-btn w-full" onClick={logout}>
            Sign out
          </button>
        </form>
      </div>
    </div>
  )
}
