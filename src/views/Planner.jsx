import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowRight, ArrowUp, CalendarDays, Layers, Plus, Save, Sparkles, Trash2, Wand2 } from 'lucide-react'
import { useApp } from '../state/AppContext'
import { availableMinutes, buildSchedule, dayWindows, optimizeOrder, totalChangeover } from '../lib/scheduler'
import { Badge, Card, EmptyState, Field, SectionTitle, Stat } from '../components/ui'
import GanttChart from '../components/GanttChart'
import { addDaysKey, dateLabel, durationLabel, fromDateKey, toHM } from '../lib/time'

const toDemand = (items) =>
  items.map((j) => ({ key: `${j.productCode}_${j.id}`, productCode: j.productCode, familyId: j.familyId, quantity: j.quantity }))

export default function Planner() {
  const { lines, products, families, matrix, schedules, saveSchedule, dateKey, setDateKey, status } = useApp()
  const [lineId, setLineId] = useState(lines[0]?.id ?? '')
  const [demand, setDemand] = useState([])
  const [nextDemand, setNextDemand] = useState([])
  const [message, setMessage] = useState(null)

  const line = lines.find((l) => l.id === lineId) ?? lines[0]
  const nextDateKey = addDaysKey(dateKey, 1)
  const familyById = (id) => families.find((f) => f.id === id)

  useEffect(() => {
    if (!line) return
    const existing = schedules[line.id]
    setDemand(existing?.dateKey === dateKey ? toDemand(existing.items) : [])
    setNextDemand(existing?.dateKey === nextDateKey ? toDemand(existing.items) : [])
    setMessage(null)
  }, [lineId, dateKey, line?.id, status])

  const enrich = (list) =>
    list.map((d) => {
      const p = products.find((x) => x.code === d.productCode)
      return { ...d, familyId: p?.familyId ?? d.familyId, outputPerHour: p?.outputPerHour ?? 1 }
    })

  const enriched = useMemo(() => enrich(demand), [demand, products])
  const enrichedNext = useMemo(() => enrich(nextDemand), [nextDemand, products])

  const preview = useMemo(() => {
    if (!line || enriched.length === 0) return []
    return buildSchedule({ line, dateKey, demand: enriched, matrix, startMs: fromDateKey(dateKey) })
  }, [line, dateKey, enriched, matrix])

  const previewNext = useMemo(() => {
    if (!line || enrichedNext.length === 0) return []
    return buildSchedule({ line, dateKey: nextDateKey, demand: enrichedNext, matrix, startMs: fromDateKey(nextDateKey) })
  }, [line, nextDateKey, enrichedNext, matrix])

  const windows = useMemo(() => (line ? dayWindows(line, dateKey) : []), [line, dateKey])
  const capacity = line ? availableMinutes(line, dateKey) : 0
  const runMin = preview.reduce((a, j) => a + (j.end - j.start) / 60000, 0)
  const coMin = totalChangeover(enriched, matrix)
  const totalQty = enriched.reduce((a, d) => a + Number(d.quantity || 0), 0)
  const nextQty = enrichedNext.reduce((a, d) => a + Number(d.quantity || 0), 0)

  const addRow = (code) => {
    const p = products.find((x) => x.code === code)
    if (!p) return
    setDemand((d) => [...d, { key: `${code}_${Date.now()}`, productCode: code, familyId: p.familyId, quantity: 100 }])
  }

  const move = (idx, dir) => {
    setDemand((d) => {
      const next = [...d]
      const target = idx + dir
      if (target < 0 || target >= next.length) return d
      ;[next[idx], next[target]] = [next[target], next[idx]]
      return next
    })
  }

  const optimize = () => {
    if (enriched.length < 2) return
    const { order, before, after } = optimizeOrder(enriched, matrix)
    setDemand(order.map((o) => ({ key: o.key, productCode: o.productCode, familyId: o.familyId, quantity: o.quantity })))
    setMessage({
      tone: 'success',
      text: `Optimized: changeover time reduced from ${before} to ${after} min (${before - after} min saved).`,
    })
  }

  const save = () => {
    if (!line) return
    const items = preview.map((j, idx) => ({
      ...j,
      id: `job_${Date.now()}_${idx}`,
      status: 'planned',
      produced: 0,
      changeoverFrom: idx > 0 ? preview[idx - 1].productCode : null,
    }))
    saveSchedule(line.id, items, dateKey)
    setMessage({ tone: 'success', text: `Schedule saved for ${line.name} on ${dateLabel(dateKey)}.` })
  }

  const saveNext = () => {
    if (!line) return
    const items = previewNext.map((j, idx) => ({
      ...j,
      id: `job_${Date.now()}_n${idx}`,
      status: 'planned',
      produced: 0,
      changeoverFrom: idx > 0 ? previewNext[idx - 1].productCode : null,
    }))
    saveSchedule(line.id, items, nextDateKey)
    setMessage({ tone: 'success', text: `Next batch saved for ${line.name} on ${dateLabel(nextDateKey)}.` })
  }

  const carryOver = () => {
    setNextDemand(demand.map((d) => ({ ...d, key: `${d.productCode}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` })))
    setMessage({ tone: 'success', text: `Copied ${demand.length} jobs into the next batch.` })
  }

  if (!line) {
    return <EmptyState icon={CalendarDays} title="No production line" text="Configure a line in the Admin area before planning." />
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-[220px]">
              <Field label="Production line">
                <select className="app-input" value={line.id} onChange={(e) => setLineId(e.target.value)}>
                  {lines.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.code})
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="w-[190px]">
              <Field label="Schedule date">
                <input type="date" className="app-input" value={dateKey} onChange={(e) => setDateKey(e.target.value)} />
              </Field>
            </div>
            <div className="flex gap-1.5 pb-0.5">
              <button type="button" className="app-btn app-btn-sm" onClick={() => setDateKey(addDaysKey(dateKey, -1))}>
                −1 day
              </button>
              <button type="button" className="app-btn app-btn-sm" onClick={() => setDateKey(addDaysKey(dateKey, 1))}>
                +1 day
              </button>
            </div>
          </div>
          <div className="flex gap-2">
            <button type="button" className="app-btn" onClick={optimize} disabled={demand.length < 2}>
              <Wand2 size={14} /> Auto-optimize
            </button>
            <button type="button" className="app-btn app-btn-primary" onClick={save} disabled={demand.length === 0}>
              <Save size={14} /> Save schedule
            </button>
          </div>
        </div>
        {message && (
          <div
            className="mt-3 flex items-center gap-2 rounded-[8px] px-3 py-2 text-[12px] font-semibold"
            style={{ background: message.tone === 'success' ? '#e8f9e7' : '#fdebec', color: message.tone === 'success' ? '#084f06' : '#630304' }}
          >
            <Sparkles size={13} /> {message.text}
          </div>
        )}
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Planned quantity" value={totalQty.toLocaleString('en-GB')} unit="units" />
        <Stat label="Run time" value={durationLabel(runMin)} />
        <Stat label="Changeover" value={`${coMin} min`} tone={coMin > 120 ? '#b6000f' : '#1f1f23'} />
        <Stat label="Net capacity" value={durationLabel(capacity)} tone={runMin + coMin > capacity ? '#b6000f' : '#084f06'} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
        <Card>
          <SectionTitle
            icon={CalendarDays}
            title="Build the schedule"
            subtitle="Pick product codes, set quantities and order the sequence. Changeover time is inserted automatically."
          />
          <div className="mb-3 flex flex-wrap gap-1.5">
            {products.map((p) => (
              <button key={p.code} type="button" className="app-chip" onClick={() => addRow(p.code)}>
                <span className="inline-block h-2 w-2 rounded-full" style={{ background: familyById(p.familyId)?.color }} />
                {p.code}
                <Plus size={11} />
              </button>
            ))}
          </div>

          {demand.length === 0 ? (
            <EmptyState icon={CalendarDays} title="No jobs yet" text="Click a product code above to add it to the sequence." />
          ) : (
            <div className="app-scroll">
              <table className="app-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Product</th>
                    <th>Family</th>
                    <th>Quantity</th>
                    <th>Changeover</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {enriched.map((d, idx) => {
                    const co = idx === 0 ? 0 : matrix?.[enriched[idx - 1].familyId]?.[d.familyId] ?? 0
                    return (
                      <tr key={d.key}>
                        <td className="text-[#60606c]">{idx + 1}</td>
                        <td className="font-bold">{d.productCode}</td>
                        <td>
                          <span className="inline-flex items-center gap-1.5 text-[11.5px]">
                            <span className="inline-block h-2 w-2 rounded-full" style={{ background: familyById(d.familyId)?.color }} />
                            {familyById(d.familyId)?.name}
                          </span>
                        </td>
                        <td>
                          <input
                            type="number"
                            min={1}
                            className="app-input !min-h-[30px] !w-[90px]"
                            value={d.quantity}
                            onChange={(e) =>
                              setDemand((list) =>
                                list.map((x) => (x.key === d.key ? { ...x, quantity: Math.max(1, Number(e.target.value) || 1) } : x)),
                              )
                            }
                          />
                        </td>
                        <td>
                          {co > 0 ? <Badge tone={co > 70 ? 'error' : co > 45 ? 'warning' : 'success'}>{co} min</Badge> : <span className="text-[#a7a8b1]">—</span>}
                        </td>
                        <td>
                          <div className="flex gap-1">
                            <button type="button" className="app-btn app-btn-sm" onClick={() => move(idx, -1)} title="Move up">
                              <ArrowUp size={12} />
                            </button>
                            <button type="button" className="app-btn app-btn-sm" onClick={() => move(idx, 1)} title="Move down">
                              <ArrowDown size={12} />
                            </button>
                            <button
                              type="button"
                              className="app-btn app-btn-sm"
                              onClick={() => setDemand((list) => list.filter((x) => x.key !== d.key))}
                              title="Remove"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <SectionTitle
            icon={Sparkles}
            title="Sequence preview"
            subtitle={`${line.name} · ${dateLabel(dateKey)} · shifts and breaks respected`}
            right={runMin + coMin > capacity ? <Badge tone="error">Exceeds capacity</Badge> : <Badge tone="success">Fits in shift</Badge>}
          />
          {preview.length === 0 ? (
            <EmptyState icon={Sparkles} title="Nothing to preview" text="Add product codes to see the timed sequence." />
          ) : (
            <ol className="!m-0 !list-none !p-0 space-y-2">
              {preview.map((j, idx) => {
                const fam = familyById(j.familyId)
                return (
                  <li key={j.id} className="rounded-[12px] border border-[#dedfe3] p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="flex h-6 w-6 items-center justify-center rounded-[6px] text-[11px] font-bold text-white" style={{ background: fam?.color }}>
                          {idx + 1}
                        </span>
                        <div>
                          <p className="!m-0 text-[13px] font-bold">{j.productCode}</p>
                          <p className="!m-0 text-[11px] text-[#60606c]">
                            {fam?.name} · {j.quantity} units
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="!m-0 text-[12px] font-bold">
                          {toHM(j.start)} – {toHM(j.end)}
                        </p>
                        <p className="!m-0 text-[11px] text-[#60606c]">
                          {j.changeoverMin > 0 ? `+${j.changeoverMin} min changeover` : 'no changeover'}
                        </p>
                      </div>
                    </div>
                    {j.overflow && (
                      <p className="!m-0 mt-1.5 text-[11px] font-semibold text-[#b6000f]">Extends beyond the shift window</p>
                    )}
                  </li>
                )
              })}
            </ol>
          )}

          <div className="mt-4 border-t border-dashed border-[#dedfe3] pt-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-[6px] bg-[#f5f5f7] text-[#60606c]">
                  <Layers size={13} />
                </span>
                <div>
                  <p className="!m-0 text-[12.5px] font-bold">Next batch · {dateLabel(nextDateKey)}</p>
                  <p className="!m-0 text-[11px] text-[#60606c]">
                    {enrichedNext.length} jobs · {nextQty.toLocaleString('en-GB')} units · visible to operators for preparation
                  </p>
                </div>
              </div>
              <div className="flex gap-1.5">
                <button type="button" className="app-btn app-btn-sm" onClick={carryOver} disabled={demand.length === 0} title="Copy today's sequence">
                  <ArrowRight size={12} /> Copy
                </button>
                <button type="button" className="app-btn app-btn-sm app-btn-primary" onClick={saveNext} disabled={nextDemand.length === 0}>
                  <Save size={12} /> Save
                </button>
              </div>
            </div>
            {previewNext.length === 0 ? (
              <p className="!m-0 rounded-[10px] border border-dashed border-[#dedfe3] bg-[#fafafb] px-3 py-2.5 text-[11.5px] text-[#60606c]">
                No next batch planned yet. Copy this sequence or plan {dateLabel(nextDateKey)} separately.
              </p>
            ) : (
              <ul className="!m-0 !list-none !p-0 space-y-1.5">
                {previewNext.map((j, idx) => {
                  const fam = familyById(j.familyId)
                  return (
                    <li key={j.id} className="flex items-center justify-between gap-2 rounded-[8px] bg-[#fafafb] px-2.5 py-1.5">
                      <span className="flex items-center gap-2 text-[12px] font-semibold">
                        <span className="inline-block h-2 w-2 rounded-full" style={{ background: fam?.color }} />
                        {idx + 1}. {j.productCode}
                        <span className="font-normal text-[#60606c]">· {j.quantity} units</span>
                      </span>
                      <span className="text-[11px] text-[#60606c]">
                        {toHM(j.start)} – {toHM(j.end)}
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </Card>
      </div>

      <GanttChart
        items={preview}
        windows={windows}
        families={families}
        dateKey={dateKey}
        title="Gantt chart"
        subtitle={`${line.name} · ${dateLabel(dateKey)} · ${preview.length} jobs · changeover and breaks shown`}
      />
    </div>
  )
}
