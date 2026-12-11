import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Check, ClipboardList, Clock, Layers, Plus, Trash2 } from 'lucide-react'
import { useApp } from '../state/AppContext'
import { lineStatusAt } from '../lib/scheduler'
import { Badge, Card, EmptyState, Field, ProgressBar, SectionTitle, StatusBadge } from '../components/ui'
import { FAILURE_REASONS } from '../lib/seed'
import { addDaysKey, dateLabel, durationLabel, toHM } from '../lib/time'

export default function Operator() {
  const { lines, schedules, failures, products, now, dateKey, reportProduction, addFailure, removeFailure, user } = useApp()
  const [lineId, setLineId] = useState(user?.line && lines.some((l) => l.id === user.line) ? user.line : lines[0]?.id ?? '')
  const [drafts, setDrafts] = useState({})
  const [form, setForm] = useState({ time: '', durationMin: 15, reason: FAILURE_REASONS[0], note: '' })
  const [flash, setFlash] = useState(null)

  useEffect(() => {
    if (user?.line && lines.some((l) => l.id === user.line)) setLineId(user.line)
  }, [user?.line, lines])

  const line = lines.find((l) => l.id === lineId) ?? lines[0]
  const schedule = line ? schedules[line.id] : null
  const items = schedule?.items ?? []
  const status = line ? lineStatusAt(line, schedule, failures, now) : { state: 'idle' }
  const lineFailures = useMemo(() => failures.filter((f) => f.lineId === line?.id), [failures, line?.id])

  const nextDateKey = addDaysKey(dateKey, 1)
  const nextSchedule = line ? schedules[line.id] : null
  const nextItems = nextSchedule?.dateKey === nextDateKey ? nextSchedule.items : []

  const productName = (code) => products.find((p) => p.code === code)?.name ?? ''

  const submitProduction = (job) => {
    const raw = drafts[job.id]
    const value = raw === undefined || raw === '' ? job.produced : Number(raw)
    reportProduction(line.id, job.id, value)
    setDrafts((d) => ({ ...d, [job.id]: undefined }))
    setFlash(`Reported ${value} units for ${job.productCode}.`)
  }

  const submitFailure = (e) => {
    e.preventDefault()
    if (!line) return
    const [h, m] = (form.time || '00:00').split(':').map(Number)
    const start = new Date(now)
    start.setHours(h || 0, m || 0, 0, 0)
    addFailure({
      lineId: line.id,
      jobId: status.job?.id ?? null,
      start: start.getTime(),
      durationMin: Math.max(1, Number(form.durationMin) || 1),
      reason: form.reason,
      note: form.note.trim(),
      reportedBy: user?.name ?? 'Operator',
    })
    setForm({ time: '', durationMin: 15, reason: FAILURE_REASONS[0], note: '' })
    setFlash('Failure recorded and added to the line downtime log.')
  }

  if (!line) {
    return <EmptyState icon={ClipboardList} title="No production line" text="Ask an administrator to configure a line first." />
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="w-[240px]">
            <Field label="My line">
              <select className="app-input" value={line.id} onChange={(e) => setLineId(e.target.value)}>
                {lines.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.code})
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge state={status.state} />
            <Badge tone="info">{dateLabel(dateKey)}</Badge>
          </div>
        </div>
        {flash && (
          <div className="mt-3 flex items-center gap-2 rounded-[8px] bg-[#e8f9e7] px-3 py-2 text-[12px] font-semibold text-[#084f06]">
            <Check size={13} /> {flash}
          </div>
        )}
      </Card>

      <div className="grid gap-4 xl:grid-cols-[1.35fr_1fr]">
        <div className="space-y-4">
        <Card>
          <SectionTitle
            icon={ClipboardList}
            title="Today's schedule"
            subtitle="Enter the number of products produced for each job and save."
          />
          {items.length === 0 ? (
            <EmptyState icon={ClipboardList} title="No schedule for this line" text="The production planner has not published a schedule for this date yet." />
          ) : (
            <div className="space-y-2">
              {items.map((job) => {
                const isCurrent = status.job?.id === job.id && status.state === 'running'
                const progress = job.produced / Math.max(1, job.quantity)
                return (
                  <div
                    key={job.id}
                    className="rounded-[12px] border p-3"
                    style={{ borderColor: isCurrent ? '#ed071b' : '#dedfe3', background: isCurrent ? '#fffafa' : '#ffffff' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="!m-0 text-[14px] font-bold">{job.productCode}</p>
                          {isCurrent && <Badge tone="brand">In production</Badge>}
                          {job.status === 'done' && <Badge tone="success">Completed</Badge>}
                        </div>
                        <p className="!m-0 text-[11.5px] text-[#60606c]">
                          {productName(job.productCode)} · {toHM(job.start)} – {toHM(job.end)}
                          {job.changeoverMin > 0 && ` · ${job.changeoverMin} min changeover`}
                        </p>
                      </div>
                      <div className="flex items-end gap-2">
                        <div className="w-[110px]">
                          <span className="app-label">Produced</span>
                          <input
                            type="number"
                            min={0}
                            className="app-input !min-h-[32px]"
                            value={drafts[job.id] ?? job.produced}
                            onChange={(e) => setDrafts((d) => ({ ...d, [job.id]: e.target.value }))}
                          />
                        </div>
                        <button type="button" className="app-btn app-btn-primary app-btn-sm" onClick={() => submitProduction(job)}>
                          <Check size={13} /> Save
                        </button>
                      </div>
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <ProgressBar value={progress} tone={progress >= 1 ? '#084f06' : '#ed071b'} />
                      <span className="w-[92px] shrink-0 text-right text-[11px] font-semibold text-[#60606c]">
                        {job.produced} / {job.quantity}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </Card>

        <Card>
          <SectionTitle
            icon={Layers}
            title={`Next batch · ${dateLabel(nextDateKey)}`}
            subtitle="Published by the planner so you can prepare materials, tools and changeovers."
            right={nextItems.length > 0 ? <Badge tone="info">{nextItems.length} jobs</Badge> : null}
          />
          {nextItems.length === 0 ? (
            <EmptyState icon={Layers} title="No next batch published" text="The planner has not published a schedule for the next day yet." />
          ) : (
            <ul className="!m-0 !list-none !p-0 space-y-1.5">
              {nextItems.map((job, idx) => (
                <li key={job.id} className="flex items-center justify-between gap-2 rounded-[10px] border border-[#f0f0f2] px-2.5 py-2">
                  <span className="flex items-center gap-2 text-[12.5px] font-semibold">
                    <span className="flex h-5 w-5 items-center justify-center rounded-[5px] bg-[#f5f5f7] text-[10px] font-bold text-[#60606c]">
                      {idx + 1}
                    </span>
                    {job.productCode}
                    <span className="font-normal text-[#60606c]">· {job.quantity} units</span>
                  </span>
                  <span className="text-right text-[11px] text-[#60606c]">
                    {toHM(job.start)} – {toHM(job.end)}
                    {job.changeoverMin > 0 && <span className="block">+{job.changeoverMin} min changeover</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <SectionTitle icon={AlertTriangle} title="Report a failure" subtitle="Record downtime with time, duration and reason." />
            <form onSubmit={submitFailure} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Start time">
                  <input type="time" className="app-input" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} required />
                </Field>
                <Field label="Duration (min)">
                  <input
                    type="number"
                    min={1}
                    className="app-input"
                    value={form.durationMin}
                    onChange={(e) => setForm({ ...form, durationMin: e.target.value })}
                  />
                </Field>
              </div>
              <Field label="Reason">
                <select className="app-input" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })}>
                  {FAILURE_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Details (optional)">
                <textarea
                  className="app-input !min-h-[64px]"
                  placeholder="What happened, which station, what was done?"
                  value={form.note}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                />
              </Field>
              <button type="submit" className="app-btn app-btn-primary w-full">
                <Plus size={14} /> Record failure
              </button>
            </form>
          </Card>

          <Card>
            <SectionTitle icon={Clock} title="Failure log" subtitle={`${lineFailures.length} entries · ${durationLabel(lineFailures.reduce((a, f) => a + f.durationMin, 0))} total downtime`} />
            {lineFailures.length === 0 ? (
              <EmptyState icon={Clock} title="No failures recorded" text="Downtime entries for this line will appear here." />
            ) : (
              <ul className="!m-0 !list-none !p-0 space-y-2">
                {lineFailures.map((f) => (
                  <li key={f.id} className="rounded-[10px] border border-[#f0f0f2] p-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="!m-0 text-[12.5px] font-bold text-[#630304]">{f.reason}</p>
                        <p className="!m-0 text-[11px] text-[#60606c]">
                          {toHM(f.start)} · {durationLabel(f.durationMin)} · {f.reportedBy}
                        </p>
                        {f.note && <p className="!m-0 mt-1 text-[11px] text-[#1f1f23]">{f.note}</p>}
                      </div>
                      <button type="button" className="app-btn app-btn-sm" onClick={() => removeFailure(f.id)} title="Delete entry">
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
