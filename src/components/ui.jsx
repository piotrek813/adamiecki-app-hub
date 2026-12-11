import { cx, STATUS_META } from '../lib/time'

export function Card({ children, className = '', padded = true }) {
  return <div className={cx('app-card', padded && 'p-4', className)}>{children}</div>
}

export function SectionTitle({ icon: Icon, title, subtitle, right }) {
  return (
    <div className="flex items-start justify-between gap-3 mb-3">
      <div className="flex items-start gap-2.5">
        {Icon && (
          <span className="mt-0.5 flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#f5f5f7] text-[#60606c]">
            <Icon size={15} />
          </span>
        )}
        <div>
          <p className="!m-0 text-[14px] font-bold leading-tight text-[#1f1f23]">{title}</p>
          {subtitle && <p className="!m-0 mt-0.5 text-[11.5px] leading-snug text-[#60606c]">{subtitle}</p>}
        </div>
      </div>
      {right}
    </div>
  )
}

export function Badge({ tone = 'neutral', children }) {
  const tones = {
    neutral: { bg: '#f5f5f7', fg: '#60606c' },
    success: { bg: '#e8f9e7', fg: '#084f06' },
    info: { bg: '#edf8fe', fg: '#1c4a61' },
    warning: { bg: '#fff7e6', fg: '#664400' },
    error: { bg: '#fdebec', fg: '#630304' },
    brand: { bg: '#fdebec', fg: '#b6000f' },
  }
  const t = tones[tone] || tones.neutral
  return (
    <span className="app-badge" style={{ background: t.bg, color: t.fg }}>
      {children}
    </span>
  )
}

export function StatusBadge({ state }) {
  const meta = STATUS_META[state] || STATUS_META.idle
  return (
    <span className="app-badge" style={{ background: meta.bg, color: meta.fg }}>
      <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: meta.fg }} />
      {meta.label}
    </span>
  )
}

export function Field({ label, children, hint }) {
  return (
    <label className="block">
      <span className="app-label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[10.5px] text-[#a7a8b1]">{hint}</span>}
    </label>
  )
}

export function Stat({ label, value, unit, tone = '#1f1f23', icon: Icon }) {
  return (
    <div className="rounded-[12px] border border-[#dedfe3] bg-white px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.05em] text-[#60606c]">
        {Icon && <Icon size={12} />}
        {label}
      </div>
      <div className="mt-1 flex items-baseline gap-1">
        <span className="text-[20px] font-bold leading-none" style={{ color: tone }}>
          {value}
        </span>
        {unit && <span className="text-[11px] text-[#60606c]">{unit}</span>}
      </div>
    </div>
  )
}

export function EmptyState({ icon: Icon, title, text }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-[12px] border border-dashed border-[#dedfe3] bg-[#fafafb] px-4 py-8 text-center">
      {Icon && <Icon size={22} className="text-[#a7a8b1]" />}
      <p className="!m-0 text-[13px] font-semibold text-[#1f1f23]">{title}</p>
      {text && <p className="!m-0 max-w-[320px] text-[11.5px] text-[#60606c]">{text}</p>}
    </div>
  )
}

export function ProgressBar({ value, tone = '#ed071b', height = 6 }) {
  return (
    <div className="w-full overflow-hidden rounded-full bg-[#f0f0f2]" style={{ height }}>
      <div
        className="h-full rounded-full transition-all"
        style={{ width: `${Math.min(100, Math.max(0, value * 100))}%`, background: tone }}
      />
    </div>
  )
}
