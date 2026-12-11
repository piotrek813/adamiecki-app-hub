import { useMemo, useState } from 'react'
import { CalendarClock, Coffee, Factory, Plus, Save, Trash2, Users } from 'lucide-react'
import { useApp } from '../state/AppContext'
import { availableMinutes } from '../lib/scheduler'
import { Badge, Card, Field, SectionTitle } from '../components/ui'
import { durationLabel, parseHM, uid } from '../lib/time'

export default function LineConfig() {
  const { lines, updateLine, addLine, removeLine, dateKey } = useApp()
  const [selectedId, setSelectedId] = useState(lines[0]?.id ?? null)
  const line = lines.find((l) => l.id === selectedId) ?? lines[0]

  const capacity = useMemo(() => (line ? availableMinutes(line, dateKey) : 0), [line, dateKey])

  if (!line) {
    return (
      <Card>
        <SectionTitle icon={Factory} title="No lines yet" subtitle="Create the first production line to configure shifts and breaks." />
        <button type="button" className="app-btn app-btn-primary" onClick={addLine}>
          <Plus size={14} /> Add line
        </button>
      </Card>
    )
  }

  const patchShift = (shiftId, patch) =>
    updateLine(line.id, { shifts: line.shifts.map((s) => (s.id === shiftId ? { ...s, ...patch } : s)) })
  const patchBreak = (breakId, patch) =>
    updateLine(line.id, { breaks: line.breaks.map((b) => (b.id === breakId ? { ...b, ...patch } : b)) })

  const shiftMinutes = line.shifts.reduce((acc, s) => {
    const s1 = parseHM(s.start)
    const s2 = parseHM(s.end)
    return acc + (s2 > s1 ? s2 - s1 : s2 + 1440 - s1)
  }, 0)
  const breakMinutes = line.breaks.reduce((a, b) => a + Number(b.duration || 0), 0)

  return (
    <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
      <Card padded={false} className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#dedfe3] px-3 py-2.5">
          <p className="!m-0 text-[11px] font-bold uppercase tracking-[0.05em] text-[#60606c]">Production lines</p>
          <button type="button" className="app-btn app-btn-sm" onClick={addLine} title="Add line">
            <Plus size={13} />
          </button>
        </div>
        <ul className="!m-0 !p-0 list-none">
          {lines.map((l) => (
            <li key={l.id}>
              <button
                type="button"
                onClick={() => setSelectedId(l.id)}
                className="!flex !w-full !flex-col !items-start !justify-start !rounded-none !border-0 !border-b !border-[#f0f0f2] !px-3 !py-2.5 !text-left"
                style={{ background: l.id === line.id ? '#fdebec' : '#ffffff' }}
              >
                <span className="text-[13px] font-bold" style={{ color: l.id === line.id ? '#b6000f' : '#1f1f23' }}>
                  {l.name}
                </span>
                <span className="text-[11px] text-[#60606c]">
                  {l.code} · {l.shifts.length} shifts · {l.baseWorkers} workers
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Card>

      <div className="space-y-4">
        <Card>
          <SectionTitle
            icon={Factory}
            title="Line identity"
            subtitle="Name, code and the base crew size used when a shift has no override."
            right={
              lines.length > 1 && (
                <button type="button" className="app-btn app-btn-sm" onClick={() => removeLine(line.id)}>
                  <Trash2 size={13} /> Remove line
                </button>
              )
            }
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Line name">
              <input className="app-input" value={line.name} onChange={(e) => updateLine(line.id, { name: e.target.value })} />
            </Field>
            <Field label="Line code">
              <input className="app-input" value={line.code} onChange={(e) => updateLine(line.id, { code: e.target.value })} />
            </Field>
            <Field label="Base number of workers">
              <input
                type="number"
                min={1}
                className="app-input"
                value={line.baseWorkers}
                onChange={(e) => updateLine(line.id, { baseWorkers: Number(e.target.value) || 1 })}
              />
            </Field>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <Badge tone="info">Shift time {durationLabel(shiftMinutes)}</Badge>
            <Badge tone="warning">Breaks {durationLabel(breakMinutes)}</Badge>
            <Badge tone="success">Net capacity {durationLabel(capacity)}</Badge>
          </div>
        </Card>

        <Card>
          <SectionTitle
            icon={Users}
            title="Shifts"
            subtitle="Shift windows per day and the number of workers staffed in each shift."
            right={
              <button
                type="button"
                className="app-btn app-btn-sm"
                onClick={() =>
                  updateLine(line.id, {
                    shifts: [...line.shifts, { id: uid('sh'), name: 'New shift', start: '06:00', end: '14:00', workers: line.baseWorkers }],
                  })
                }
              >
                <Plus size={13} /> Add shift
              </button>
            }
          />
          <div className="app-scroll">
            <table className="app-table">
              <thead>
                <tr>
                  <th>Shift</th>
                  <th>Start</th>
                  <th>End</th>
                  <th>Workers</th>
                  <th>Length</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {line.shifts.map((s) => {
                  const s1 = parseHM(s.start)
                  const s2 = parseHM(s.end)
                  const len = s2 > s1 ? s2 - s1 : s2 + 1440 - s1
                  return (
                    <tr key={s.id}>
                      <td>
                        <input className="app-input !min-h-[30px]" value={s.name} onChange={(e) => patchShift(s.id, { name: e.target.value })} />
                      </td>
                      <td>
                        <input type="time" className="app-input !min-h-[30px]" value={s.start} onChange={(e) => patchShift(s.id, { start: e.target.value })} />
                      </td>
                      <td>
                        <input type="time" className="app-input !min-h-[30px]" value={s.end} onChange={(e) => patchShift(s.id, { end: e.target.value })} />
                      </td>
                      <td>
                        <input
                          type="number"
                          min={1}
                          className="app-input !min-h-[30px] !w-[80px]"
                          value={s.workers}
                          onChange={(e) => patchShift(s.id, { workers: Number(e.target.value) || 1 })}
                        />
                      </td>
                      <td className="text-[#60606c]">{durationLabel(len)}</td>
                      <td>
                        <button
                          type="button"
                          className="app-btn app-btn-sm"
                          onClick={() => updateLine(line.id, { shifts: line.shifts.filter((x) => x.id !== s.id) })}
                          title="Remove shift"
                        >
                          <Trash2 size={12} />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <SectionTitle
            icon={Coffee}
            title="Breaks"
            subtitle="Breaks pause the line and are excluded from available production time."
            right={
              <button
                type="button"
                className="app-btn app-btn-sm"
                onClick={() => updateLine(line.id, { breaks: [...line.breaks, { id: uid('br'), name: 'Break', start: '12:00', duration: 15 }] })}
              >
                <Plus size={13} /> Add break
              </button>
            }
          />
          <div className="app-scroll">
            <table className="app-table">
              <thead>
                <tr>
                  <th>Break</th>
                  <th>Start</th>
                  <th>Duration (min)</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {line.breaks.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <input className="app-input !min-h-[30px]" value={b.name} onChange={(e) => patchBreak(b.id, { name: e.target.value })} />
                    </td>
                    <td>
                      <input type="time" className="app-input !min-h-[30px]" value={b.start} onChange={(e) => patchBreak(b.id, { start: e.target.value })} />
                    </td>
                    <td>
                      <input
                        type="number"
                        min={5}
                        step={5}
                        className="app-input !min-h-[30px] !w-[90px]"
                        value={b.duration}
                        onChange={(e) => patchBreak(b.id, { duration: Number(e.target.value) || 0 })}
                      />
                    </td>
                    <td>
                      <button
                        type="button"
                        className="app-btn app-btn-sm"
                        onClick={() => updateLine(line.id, { breaks: line.breaks.filter((x) => x.id !== b.id) })}
                        title="Remove break"
                      >
                        <Trash2 size={12} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="!m-0 mt-3 flex items-center gap-1.5 text-[11px] text-[#60606c]">
            <CalendarClock size={12} /> Changes are saved automatically and applied to the planner immediately.
            <Save size={12} className="ml-1 text-[#084f06]" />
          </p>
        </Card>
      </div>
    </div>
  )
}
