import { useMemo } from 'react'
import { CalendarRange, Clock } from 'lucide-react'
import { Badge, Card, EmptyState, SectionTitle } from '../components/ui'
import { dateLabel, toHM } from '../lib/time'

const PX_PER_MIN = 1.15

// Gantt chart of a schedule: one row per job plus a time axis with
// shift/break shading and changeover blocks.
export default function GanttChart({ items, windows, families, dateKey, title = 'Gantt chart', subtitle }) {
  const familyById = (id) => families.find((f) => f.id === id)

  const range = useMemo(() => {
    const starts = [...items.map((j) => j.start), ...windows.map((w) => w.start)]
    const ends = [...items.map((j) => j.end), ...windows.map((w) => w.end)]
    if (!starts.length) return null
    const min = Math.min(...starts)
    const max = Math.max(...ends)
    return { min, max, span: Math.max(1, max - min) }
  }, [items, windows])

  const ticks = useMemo(() => {
    if (!range) return []
    const out = []
    const first = new Date(range.min)
    first.setMinutes(0, 0, 0)
    for (let t = first.getTime(); t <= range.max; t += 60 * 60000) {
      if (t >= range.min) out.push(t)
    }
    return out
  }, [range])

  if (!range || items.length === 0) {
    return <EmptyState icon={CalendarRange} title="Nothing to plot" text="Add jobs to the sequence to see the Gantt chart." />
  }

  const width = (range.span / 60000) * PX_PER_MIN
  const x = (ms) => ((ms - range.min) / 60000) * PX_PER_MIN

  return (
    <Card>
      <SectionTitle
        icon={CalendarRange}
        title={title}
        subtitle={subtitle ?? `${dateLabel(dateKey)} · ${items.length} jobs`}
        right={<Badge tone="info">{toHM(range.min)} – {toHM(range.max)}</Badge>}
      />
      <div className="app-scroll">
        <div style={{ minWidth: width + 150 }}>
          <div className="flex">
            <div className="w-[150px] shrink-0" />
            <div className="relative h-6 flex-1 border-b border-[#dedfe3]" style={{ width }}>
              {ticks.map((t) => (
                <span
                  key={t}
                  className="absolute -translate-x-1/2 text-[10px] font-semibold text-[#60606c]"
                  style={{ left: x(t) }}
                >
                  {toHM(t)}
                </span>
              ))}
            </div>
          </div>

          <div className="flex">
            <div className="w-[150px] shrink-0" />
            <div className="relative flex-1" style={{ width, height: 26 }}>
              {windows.map((w, i) => (
                <div
                  key={`w${i}`}
                  className="absolute top-0 h-full rounded-[3px]"
                  style={{
                    left: x(w.start),
                    width: Math.max(1, x(w.end) - x(w.start)),
                    background: w.breakName ? '#fdebec' : '#f5f5f7',
                  }}
                  title={w.breakName ? `${w.breakName} break` : `${w.shiftName} shift`}
                />
              ))}
              {ticks.map((t) => (
                <div key={`g${t}`} className="absolute top-0 h-full w-px bg-[#dedfe3]" style={{ left: x(t) }} />
              ))}
            </div>
          </div>

          {items.map((job, idx) => {
            const fam = familyById(job.familyId)
            const coStart = job.start - (job.changeoverMin || 0) * 60000
            return (
              <div key={job.id} className="flex items-center border-b border-[#f0f0f2] py-1">
                <div className="w-[150px] shrink-0 pr-2">
                  <p className="!m-0 truncate text-[12px] font-bold">{job.productCode}</p>
                  <p className="!m-0 truncate text-[10px] text-[#60606c]">
                    {fam?.name} · {job.quantity} pcs
                  </p>
                </div>
                <div className="relative flex-1" style={{ width, height: 30 }}>
                  {ticks.map((t) => (
                    <div key={`l${t}`} className="absolute top-0 h-full w-px bg-[#f0f0f2]" style={{ left: x(t) }} />
                  ))}
                  {job.changeoverMin > 0 && (
                    <div
                      className="absolute top-[6px] h-[18px] rounded-[4px] border border-dashed border-[#cacbd1] bg-[#fff7e6]"
                      style={{ left: x(coStart), width: Math.max(2, x(job.start) - x(coStart)) }}
                      title={`Changeover ${job.changeoverMin} min`}
                    />
                  )}
                  <div
                    className="absolute top-[4px] flex h-[22px] items-center overflow-hidden rounded-[6px] px-1.5 text-[10px] font-bold text-white"
                    style={{
                      left: x(job.start),
                      width: Math.max(6, x(job.end) - x(job.start)),
                      background: fam?.color ?? '#313135',
                    }}
                    title={`${job.productCode} · ${toHM(job.start)}–${toHM(job.end)}`}
                  >
                    <span className="truncate">{idx + 1}. {job.productCode}</span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {families.map((f) => (
          <span key={f.id} className="app-badge" style={{ background: '#f5f5f7', color: '#1f1f23' }}>
            <span className="inline-block h-2 w-2 rounded-full" style={{ background: f.color }} />
            {f.name}
          </span>
        ))}
        <span className="app-badge" style={{ background: '#fff7e6', color: '#664400' }}>
          <Clock size={10} /> Changeover
        </span>
        <span className="app-badge" style={{ background: '#fdebec', color: '#630304' }}>
          Break
        </span>
      </div>
    </Card>
  )
}
