import { useState } from 'react'
import { Check, KeyRound, Plus, ShieldCheck, Trash2, UserPlus, Users } from 'lucide-react'
import { useApp } from '../state/AppContext'
import { useAuth } from '../state/AuthContext'
import { Badge, Card, EmptyState, Field, SectionTitle } from '../components/ui'
import { ROLE_LABEL } from '../lib/seed'

const ROLES = ['admin', 'planner', 'operator', 'viewer']
const ROLE_TONE = { admin: 'brand', planner: 'info', operator: 'success', viewer: 'neutral' }

const emptyDraft = { name: '', email: '', role: 'operator', title: '', line: '', password: '' }

function suggestPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
  const bytes = new Uint32Array(12)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => chars[b % chars.length]).join('')
}

export default function Accounts() {
  const { users, lines, createUser, updateUser, resetUserPassword, removeUser } = useApp()
  const { user } = useAuth()
  const [draft, setDraft] = useState(emptyDraft)
  const [error, setError] = useState('')
  const [flash, setFlash] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    setFlash('')
    const name = draft.name.trim()
    const email = draft.email.trim().toLowerCase()
    if (!name || !email) {
      setError('Name and email are required.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Enter a valid email address.')
      return
    }
    if (draft.password.length < 8) {
      setError('The temporary password must be at least 8 characters.')
      return
    }
    const result = await createUser({
      name,
      email,
      role: draft.role,
      title: draft.title.trim() || ROLE_LABEL[draft.role],
      line: draft.line || null,
      password: draft.password,
    })
    if (!result) {
      setError('The account could not be created. The email may already be in use.')
      return
    }
    setDraft(emptyDraft)
    setError('')
    setFlash(`Account created for ${name}. Share the temporary password — they must change it at first sign-in.`)
  }

  const resetPassword = async (u) => {
    const result = await resetUserPassword(u.id)
    if (result?.temporaryPassword) {
      setError('')
      setFlash(`Temporary password for ${u.name}: ${result.temporaryPassword} — they must change it at next sign-in.`)
    }
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_1.4fr]">
      <Card>
        <SectionTitle icon={UserPlus} title="Create account" subtitle="Set a temporary password; the user changes it at first sign-in." />
        <form onSubmit={submit} className="space-y-3">
          <Field label="Full name">
            <input className="app-input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Freja Nielsen" />
          </Field>
          <Field label="Email">
            <input
              type="email"
              className="app-input"
              value={draft.email}
              onChange={(e) => setDraft({ ...draft, email: e.target.value })}
              placeholder="freja.nielsen@danfoss.com"
            />
          </Field>
          <Field label="Role">
            <select className="app-input" value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value })}>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Job title">
              <input className="app-input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="Line Operator" />
            </Field>
            <Field label="Assigned line">
              <select className="app-input" value={draft.line} onChange={(e) => setDraft({ ...draft, line: e.target.value })}>
                <option value="">All lines</option>
                {lines.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Temporary password" hint="Minimum 8 characters. The user must replace it at first sign-in.">
            <div className="flex gap-2">
              <input
                className="app-input"
                value={draft.password}
                onChange={(e) => setDraft({ ...draft, password: e.target.value })}
                placeholder="Temporary password"
              />
              <button type="button" className="app-btn app-btn-sm" onClick={() => setDraft({ ...draft, password: suggestPassword() })}>
                <KeyRound size={12} /> Generate
              </button>
            </div>
          </Field>
          {error && <p className="!m-0 rounded-[8px] bg-[#fdebec] px-3 py-2 text-[12px] font-semibold text-[#630304]">{error}</p>}
          {flash && (
            <p className="!m-0 flex items-center gap-1.5 rounded-[8px] bg-[#e8f9e7] px-3 py-2 text-[12px] font-semibold text-[#084f06]">
              <Check size={13} /> {flash}
            </p>
          )}
          <button type="submit" className="app-btn app-btn-primary w-full">
            <Plus size={14} /> Create account
          </button>
        </form>
      </Card>

      <Card>
        <SectionTitle
          icon={Users}
          title="Accounts"
          subtitle={`${users.length} accounts · role changes apply immediately`}
          right={<Badge tone="info">Admin only</Badge>}
        />
        {users.length === 0 ? (
          <EmptyState icon={Users} title="No accounts" text="Create the first account with the form." />
        ) : (
          <div className="app-scroll">
            <table className="app-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Line</th>
                  <th>Password</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#f5f5f7] text-[10px] font-bold text-[#60606c]">
                          {u.initials}
                        </span>
                        <div>
                          <p className="!m-0 text-[12.5px] font-bold">{u.name}</p>
                          <p className="!m-0 text-[10.5px] text-[#60606c]">{u.title}</p>
                        </div>
                      </div>
                    </td>
                    <td className="text-[#60606c]">{u.email ?? '—'}</td>
                    <td>
                      <select
                        className="app-input !min-h-[28px] !w-[150px] !text-[11.5px] !font-semibold"
                        value={u.role}
                        onChange={(e) => updateUser(u.id, { role: e.target.value })}
                        disabled={u.id === user?.id}
                        title={u.id === user?.id ? 'You cannot change your own role' : 'Change role'}
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABEL[r]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select
                        className="app-input !min-h-[28px] !w-[140px] !text-[11.5px]"
                        value={u.line ?? ''}
                        onChange={(e) => updateUser(u.id, { line: e.target.value || null })}
                      >
                        <option value="">All lines</option>
                        {lines.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      {u.mustChangePassword ? <Badge tone="warning">Must change</Badge> : <Badge tone="success">Set</Badge>}
                    </td>
                    <td>
                      <div className="flex items-center gap-1">
                        {u.id === user?.id && <Badge tone="success">You</Badge>}
                        <button type="button" className="app-btn app-btn-sm" onClick={() => resetPassword(u)} title="Reset password">
                          <KeyRound size={12} />
                        </button>
                        <button
                          type="button"
                          className="app-btn app-btn-sm"
                          onClick={() => removeUser(u.id)}
                          disabled={u.id === user?.id || users.length <= 1}
                          title="Delete account"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {ROLES.map((r) => (
            <Badge key={r} tone={ROLE_TONE[r]}>
              {ROLE_LABEL[r]} · {users.filter((u) => u.role === r).length}
            </Badge>
          ))}
        </div>
        <p className="!m-0 mt-3 flex items-center gap-1.5 text-[11px] text-[#60606c]">
          <ShieldCheck size={12} /> Passwords are stored as PBKDF2-SHA256 hashes. Resetting a password signs the user out everywhere.
        </p>
      </Card>
    </div>
  )
}
