import { useEffect, useState } from 'react'
import { Activity, CalendarClock, Factory, Grid3x3, Layers, Package, RotateCcw, UserCog } from 'lucide-react'
import { AuthProvider, useAuth } from './state/AuthContext'
import { AppProvider, useApp } from './state/AppContext'
import UserMenu from './components/UserMenu'
import LoginPage from './views/LoginPage'
import SetPasswordPage from './views/SetPasswordPage'
import LiveBoard from './views/LiveBoard'
import Planner from './views/Planner'
import Operator from './views/Operator'
import LineConfig from './views/LineConfig'
import ProductConfig from './views/ProductConfig'
import Accounts from './views/Accounts'
import { ROLE_LABEL } from './lib/seed'
import { cx, dateLabel, toHM } from './lib/time'

const TABS = [
  { id: 'live', label: 'Live lines', icon: Activity, roles: ['admin', 'planner', 'operator', 'viewer'] },
  { id: 'planner', label: 'Planner', icon: CalendarClock, roles: ['admin', 'planner'] },
  { id: 'operator', label: 'Operator', icon: Package, roles: ['admin', 'operator'] },
  { id: 'lines', label: 'Line setup', icon: Factory, roles: ['admin'] },
  { id: 'products', label: 'Products & matrix', icon: Grid3x3, roles: ['admin'] },
  { id: 'accounts', label: 'Accounts', icon: UserCog, roles: ['admin'] },
]

function Shell() {
  const { user, dateKey, now, resetDemo, status, error, reload } = useApp()
  const role = user?.role ?? null
  const allowed = TABS.filter((t) => (role ? t.roles.includes(role) : false))
  const [tab, setTab] = useState(allowed[0]?.id ?? 'live')

  useEffect(() => {
    if (allowed.length && !allowed.some((t) => t.id === tab)) setTab(allowed[0].id)
  }, [role])

  if (!user) {
    return (
      <div className="df-mosaic flex min-h-full items-center justify-center p-6">
        <div className="app-card w-full max-w-[520px] p-5">
          {status === 'error' ? (
            <>
              <p className="!m-0 text-[13px] font-semibold text-[#630304]">
                Cannot reach the scheduling server{error ? `: ${error}` : ''}.
              </p>
              <button type="button" className="app-btn app-btn-primary mt-3" onClick={reload}>
                Retry
              </button>
            </>
          ) : (
            <p className="!m-0 flex items-center gap-2 text-[13px] font-semibold text-[#60606c]">
              <Activity size={15} className="animate-pulse" /> Loading schedules…
            </p>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="df-mosaic min-h-full">
      <header className="sticky top-0 z-20 border-b border-[#dedfe3] bg-white">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 items-center rounded-[8px] bg-white px-2">
              <img
                src="https://cdn.mosaic.danfoss.com/npm/assets@latest/dist/logos/danfoss.svg"
                alt="Danfoss"
                style={{ height: 22, width: 'auto' }}
              />
            </div>
            <div className="h-7 w-px bg-[#dedfe3]" />
            <div>
              <p className="!m-0 text-[14px] font-bold leading-tight text-[#1f1f23]">Line Scheduling Studio</p>
              <p className="!m-0 text-[11px] leading-tight text-[#60606c]">
                {dateLabel(dateKey)} · {toHM(now)} · {ROLE_LABEL[user.role]}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {user.role === 'admin' && (
              <button type="button" className="app-btn app-btn-sm" onClick={resetDemo} title="Reset demo data">
                <RotateCcw size={13} />
              </button>
            )}
            <UserMenu />
          </div>
        </div>
        <nav className="mx-auto flex max-w-[1400px] gap-1 overflow-x-auto px-4 pb-2">
          {allowed.map((t) => (
            <button key={t.id} type="button" onClick={() => setTab(t.id)} className={cx('app-chip', tab === t.id && 'app-chip-active')}>
              <t.icon size={13} />
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-[1400px] px-4 py-4">
        {status === 'loading' && (
          <div className="app-card flex items-center gap-2 p-4 text-[13px] font-semibold text-[#60606c]">
            <Activity size={15} className="animate-pulse" /> Loading data from the scheduling server…
          </div>
        )}
        {status === 'error' && (
          <div className="app-card flex flex-wrap items-center justify-between gap-3 border-[#f5c2c7] bg-[#fdebec] p-4">
            <p className="!m-0 text-[13px] font-semibold text-[#630304]">
              Cannot reach the scheduling server{error ? `: ${error}` : ''}. Check that the API is running.
            </p>
            <button type="button" className="app-btn app-btn-sm" onClick={reload}>
              Retry
            </button>
          </div>
        )}
        {status === 'ready' && (
          <>
            {tab === 'live' && <LiveBoard />}
            {tab === 'planner' && <Planner />}
            {tab === 'operator' && <Operator />}
            {tab === 'lines' && <LineConfig />}
            {tab === 'products' && <ProductConfig />}
            {tab === 'accounts' && <Accounts />}
          </>
        )}
      </main>

      <footer className="mx-auto flex max-w-[1400px] items-center gap-1.5 px-4 pb-6 pt-2 text-[10.5px] text-[#a7a8b1]">
        <Layers size={11} /> Signed in as {user.name} · {ROLE_LABEL[user.role]}. Data is stored in the scheduling database.
      </footer>
    </div>
  )
}

function Gate() {
  const { status, user } = useAuth()

  if (status === 'checking') {
    return (
      <div className="df-mosaic flex min-h-full items-center justify-center p-6">
        <p className="!m-0 flex items-center gap-2 text-[13px] font-semibold text-[#60606c]">
          <Activity size={15} className="animate-pulse" /> Checking your session…
        </p>
      </div>
    )
  }
  if (status !== 'authenticated' || !user) return <LoginPage />
  if (user.mustChangePassword) return <SetPasswordPage />

  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  )
}
