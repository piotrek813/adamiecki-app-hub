import { useMemo } from 'react'
import { Activity, AlertTriangle, CalendarClock, Factory, Gauge, Package, Users } from 'lucide-react'
import { useApp } from '../state/AppContext'
import { availableMinutes, lineStatusAt, scheduleTotals } from '../lib/scheduler'
import { Badge, Card, EmptyState, ProgressBar, SectionTitle, Stat, StatusBadge } from '../components/ui'
import { durationLabel, toHM } from '../lib/time'

export default function LiveBoard() {
  const { lines, schedules, failures, products, now, dateKey } = useApp()

  const rows = useMemo(
    () =>
      lines.map((line) => {
        const schedule = schedules[line.id]
        const items = schedule?.items ?? []
        const status = lineStatusAt(line, schedule, failures, now)
        const totals = scheduleTotals(items)
        const capacity = availableMinutes(line, dateKey)
        const lineFailures = failures.filter((f) => f.lineId === line.id)
        const downtime = lineFailures.reduce((a, f) => a + f.durationMin, 0)
        const activeWorkers = line.shifts.find((s) => {
          const h = new Date(now).getHours() * 60 + new Date(now).getMinutes()
          const [sh, sm] = s.start.split(':').map(Number)
          const [eh, em] = s.end.split(':').map(Number)
          const start = sh * 60 + sm
          const end = eh * 60 + em
          return start < end ? h >= start && h < end : h >= start || h < end
        })
        return { line, status, totals, capacity, downtime, lineFailures, workers: activeWorkers?.workers ?? 0 }
      }),
    [lines, schedules, failures, now, dateKey],
  )

  const totalProduced = rows.reduce((a, r) => a + r.totals.produced, 0)
  const totalPlanned = rows.reduce((a, r) => a + r.totals.planned, 0)
  const running = rows.filter((r) => r.status.state === 'running').length
  const down = rows.filter((r) => r.status.state === 'down').length

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Lines running" value={`${running}/${lines.length}`} icon={Factory} tone="#084f06" />
        <Stat label="Units produced today" value={totalProduced.toLocaleString('en-GB')} unit={`of ${totalPlanned.toLocaleString('en-GB')}`} icon={Package} />
        <Stat label="Lines with failure" value={down} icon={AlertTriangle} tone={down ? '#b6000f' : '#1f1f23'} />
        <Stat label="Open downtime" value={durationLabel(rows.reduce((a, r) => a + r.downtime, 0))} icon={Activity} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {rows.map(({ line, status, totals, capacity, downtime, lineFailures, workers }) => {
          const progress = totals.planned ? totals.produced / totals.planned : 0
          const utilisation = capacity ? Math.min(1, totals.runMin / capacity) : 0
          return (
            <Card key={line.id}>
              <SectionTitle
                icon={Factory}
                title={`${line.name} · ${line.code}`}
                subtitle={`${line.shifts.length} shifts · base ${line.baseWorkers} workers`}
                right={<StatusBadge state={status.state} />}
              />

              <div className="rounded-[12px] border border-[#dedfe3] bg-[#fafafb] p-3">
                {status.state === 'down' ? (
                  <div className="flex items-start gap-2">
                    <AlertTriangle size={16} className="mt-0.5 text-[#b6000f]" />
                    <div>
                      <p className="!m-0 text-[13px] font-bold text-[#630304]">{status.failure.reason}</p>
                      <p className="!m-0 text-[11.5px] text-[#60606c]">
                        Reported {toHM(status.failure.start)} · {durationLabel(status.failure.durationMin)} · {status.failure.reportedBy}
                      </p>
                    </div>
                  </div>
                ) : status.job ? (
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="!m-0 text-[15px] font-bold text-[#1f1f23]">{status.job.productCode}</p>
                      <p className="!m-0 text-[11.5px] text-[#60606c]">
                        {toHM(status.job.start)} – {toHM(status.job.end)}
                      </p>
                    </div>
                    <p className="!m-0 mb-2 text-[11.5px] text-[#60606c]">
                      {status.state === 'running'
                        ? `${status.job.produced} / ${status.job.quantity} units reported`
                        : status.state === 'changeover'
                          ? `Changeover ${status.job.changeoverMin} min before start`
                          : status.detail}
                    </p>
                    <ProgressBar
                      value={status.state === 'running' ? status.job.produced / Math.max(1, status.job.quantity) : 0}
                      tone={status.state === 'changeover' ? '#664400' : '#ed071b'}
                    />
                  </div>
                ) : (
                  <p className="!m-0 text-[12px] text-[#60606c]">No job scheduled at the moment.</p>
                )}
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <MiniStat icon={Package} label="Produced" value={totals.produced.toLocaleString('en-GB')} />
                <MiniStat icon={Gauge} label="Utilisation" value={`${Math.round(utilisation * 100)}%`} />
                <MiniStat icon={CalendarClock} label="Changeover" value={`${totals.changeover} min`} />
                <MiniStat icon={Users} label="On shift" value={workers} />
              </div>

              <div className="mt-3">
                <div className="mb-1 flex items-center justify-between text-[11px] text-[#60606c]">
                  <span>Plan completion</span>
                  <span className="font-semibold text-[#1f1f23]">{Math.round(progress * 100)}%</span>
                </div>
                <ProgressBar value={progress} tone="#084f06" height={8} />
              </div>

              {lineFailures.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {lineFailures.slice(0, 3).map((f) => (
                    <Badge key={f.id} tone="error">
                      {f.reason} · {f.durationMin} min
                    </Badge>
                  ))}
                </div>
              )}
            </Card>
          )
        })}
        {rows.length === 0 && <EmptyState icon={Factory} title="No lines configured" text="An administrator can add production lines in the Admin area." />}
      </div>
    </div>
  )
}

function MiniStat({ icon: Icon, label, value }) {
  return (
    <div className="rounded-[8px] border border-[#f0f0f2] px-2 py-1.5">
      <div className="flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-[0.05em] text-[#a7a8b1]">
        <Icon size={10} />
        {label}
      </div>
      <div className="text-[13px] font-bold text-[#1f1f23]">{value}</div>
    </div>
  )
}
