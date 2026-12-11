import { useState } from 'react'
import { KeyRound, LogOut, ShieldCheck } from 'lucide-react'
import { useAuth } from '../state/AuthContext'
import { ROLE_LABEL } from '../lib/seed'

export default function UserMenu() {
  const { user, logout, changePassword } = useAuth()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ current: '', next: '', confirm: '' })
  const [message, setMessage] = useState(null)

  if (!user) return null

  const submit = async (e) => {
    e.preventDefault()
    if (form.next.length < 8) {
      setMessage({ tone: 'error', text: 'New password must be at least 8 characters.' })
      return
    }
    if (form.next !== form.confirm) {
      setMessage({ tone: 'error', text: 'The new passwords do not match.' })
      return
    }
    try {
      await changePassword(form.current, form.next)
    } catch (err) {
      setMessage({ tone: 'error', text: err.message })
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        className="app-btn app-btn-sm"
        onClick={() => {
          setOpen((v) => !v)
          setMessage(null)
        }}
        aria-expanded={open}
      >
        <span className="flex h-4 w-4 items-center justify-center rounded-[4px] bg-[#ed071b] text-[8px] font-bold text-white">
          {user.initials}
        </span>
        {user.name}
      </button>

      {open && (
        <div className="absolute right-0 z-30 mt-1 w-[290px] rounded-[12px] border border-[#dedfe3] bg-white p-3 shadow-lg">
          <p className="!m-0 text-[12.5px] font-bold text-[#1f1f23]">{user.name}</p>
          <p className="!m-0 text-[11px] text-[#60606c]">
            {ROLE_LABEL[user.role]} · {user.email}
          </p>

          <form onSubmit={submit} className="mt-3 space-y-2 border-t border-[#f0f0f2] pt-3">
            <p className="!m-0 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.05em] text-[#60606c]">
              <KeyRound size={11} /> Change password
            </p>
            <input
              type="password"
              className="app-input !min-h-[30px]"
              placeholder="Current password"
              autoComplete="current-password"
              value={form.current}
              onChange={(e) => setForm({ ...form, current: e.target.value })}
            />
            <input
              type="password"
              className="app-input !min-h-[30px]"
              placeholder="New password (min. 8 characters)"
              autoComplete="new-password"
              value={form.next}
              onChange={(e) => setForm({ ...form, next: e.target.value })}
            />
            <input
              type="password"
              className="app-input !min-h-[30px]"
              placeholder="Repeat new password"
              autoComplete="new-password"
              value={form.confirm}
              onChange={(e) => setForm({ ...form, confirm: e.target.value })}
            />
            {message && (
              <p
                className="!m-0 rounded-[6px] px-2 py-1.5 text-[11px] font-semibold"
                style={{ background: message.tone === 'error' ? '#fdebec' : '#e8f9e7', color: message.tone === 'error' ? '#630304' : '#084f06' }}
              >
                {message.text}
              </p>
            )}
            <button type="submit" className="app-btn app-btn-sm w-full">
              <ShieldCheck size={12} /> Update password
            </button>
          </form>

          <button type="button" className="app-btn app-btn-sm mt-2 w-full" onClick={logout}>
            <LogOut size={12} /> Sign out
          </button>
        </div>
      )}
    </div>
  )
}
