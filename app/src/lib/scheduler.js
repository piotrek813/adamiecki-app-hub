// Scheduling engine: shift/break calendars, job placement and the
// changeover-aware auto-optimizer.
import { fromDateKey, parseHM } from './time'

const MIN = 60000

// Returns the working windows of a line for one calendar day.
// Windows are split by breaks and clipped to shift boundaries.
export function dayWindows(line, dateKey) {
  const dayStart = fromDateKey(dateKey)
  const windows = []

  line.shifts.forEach((shift) => {
    const s = parseHM(shift.start)
    const e = parseHM(shift.end)
    const startMs = dayStart + s * MIN
    const endMs = dayStart + (e > s ? e : e + 24 * 60) * MIN

    const cuts = line.breaks
      .map((b) => {
        const bs = parseHM(b.start)
        const bStart = dayStart + bs * MIN
        const bEnd = bStart + b.duration * MIN
        return { start: bStart, end: bEnd, name: b.name }
      })
      .filter((b) => b.start >= startMs && b.start < endMs)
      .sort((a, b) => a.start - b.start)

    let cursor = startMs
    cuts.forEach((cut) => {
      if (cut.start > cursor) windows.push({ start: cursor, end: cut.start, shiftId: shift.id, shiftName: shift.name, workers: shift.workers })
      windows.push({ start: cut.start, end: cut.end, shiftId: shift.id, shiftName: shift.name, workers: shift.workers, breakName: cut.name })
      cursor = Math.max(cursor, cut.end)
    })
    if (cursor < endMs) windows.push({ start: cursor, end: endMs, shiftId: shift.id, shiftName: shift.name, workers: shift.workers })
  })

  return windows.sort((a, b) => a.start - b.start)
}

export function workingWindows(line, dateKey) {
  return dayWindows(line, dateKey).filter((w) => !w.breakName)
}

export function breakWindows(line, dateKey) {
  return dayWindows(line, dateKey).filter((w) => w.breakName)
}

// Total productive minutes available on a line for a day.
export function availableMinutes(line, dateKey) {
  return workingWindows(line, dateKey).reduce((acc, w) => acc + (w.end - w.start) / MIN, 0)
}

// Advance a timestamp by `minutes` of productive time, skipping breaks and
// time outside shifts. Returns { start, end }.
export function placeJob(line, dateKey, fromMs, minutes) {
  const windows = workingWindows(line, dateKey)
  let remaining = minutes
  let cursor = fromMs
  let start = null
  for (const w of windows) {
    if (w.end <= cursor) continue
    const segStart = Math.max(cursor, w.start)
    if (start === null) start = segStart
    const capacity = (w.end - segStart) / MIN
    if (capacity >= remaining) {
      return { start, end: segStart + remaining * MIN, overflow: false }
    }
    remaining -= capacity
    cursor = w.end
  }
  // Not enough capacity left today: spill into the next day linearly.
  const end = (start ?? fromMs) + minutes * MIN
  return { start: start ?? fromMs, end, overflow: true }
}

export function changeoverMinutes(matrix, fromFamilyId, toFamilyId) {
  if (!fromFamilyId || !toFamilyId || fromFamilyId === toFamilyId) return 0
  return matrix?.[fromFamilyId]?.[toFamilyId] ?? 0
}

// Build a schedule from an ordered list of demand lines.
// demand: [{ productCode, familyId, quantity, outputPerHour }]
export function buildSchedule({ line, dateKey, demand, matrix, startMs, changeoverFactor = 1 }) {
  let cursor = startMs
  let prevFamily = null
  const items = []
  demand.forEach((d) => {
    const co = Math.round(changeoverMinutes(matrix, prevFamily, d.familyId) * changeoverFactor)
    if (co > 0) cursor += co * MIN
    const runMin = Math.max(1, Math.round((d.quantity / Math.max(1, d.outputPerHour)) * 60))
    const placed = placeJob(line, dateKey, cursor, runMin)
    items.push({
      id: `job_${d.productCode}_${items.length}`,
      productCode: d.productCode,
      familyId: d.familyId,
      quantity: d.quantity,
      start: placed.start,
      end: placed.end,
      status: 'planned',
      produced: 0,
      changeoverFrom: prevFamily ? d.prevCode ?? null : null,
      changeoverMin: co,
      overflow: placed.overflow,
    })
    cursor = placed.end
    prevFamily = d.familyId
  })
  return items
}

// Total changeover minutes for an ordered demand list.
export function totalChangeover(demand, matrix) {
  let prev = null
  let total = 0
  demand.forEach((d) => {
    total += changeoverMinutes(matrix, prev, d.familyId)
    prev = d.familyId
  })
  return total
}

// Greedy nearest-neighbour sequencing on the changeover matrix, then a
// 2-opt improvement pass. Keeps the earliest demand first as the anchor.
export function optimizeOrder(demand, matrix) {
  if (demand.length <= 1) return { order: demand, before: 0, after: 0 }

  const before = totalChangeover(demand, matrix)
  const remaining = [...demand]
  const order = [remaining.shift()]

  while (remaining.length) {
    const last = order[order.length - 1]
    let bestIdx = 0
    let bestCost = Infinity
    remaining.forEach((cand, idx) => {
      const cost = changeoverMinutes(matrix, last.familyId, cand.familyId)
      if (cost < bestCost) {
        bestCost = cost
        bestIdx = idx
      }
    })
    order.push(remaining.splice(bestIdx, 1)[0])
  }

  // 2-opt: reverse segments when it lowers total changeover time.
  let improved = true
  let guard = 0
  while (improved && guard < 60) {
    improved = false
    guard += 1
    for (let i = 1; i < order.length - 1; i += 1) {
      for (let j = i + 1; j < order.length; j += 1) {
        const candidate = [...order.slice(0, i), ...order.slice(i, j + 1).reverse(), ...order.slice(j + 1)]
        if (totalChangeover(candidate, matrix) < totalChangeover(order, matrix)) {
          order.splice(0, order.length, ...candidate)
          improved = true
        }
      }
    }
  }

  return { order, before, after: totalChangeover(order, matrix) }
}

// Live status of a line at a given moment.
export function lineStatusAt(line, schedule, failures, nowMs) {
  const items = schedule?.items ?? []
  const activeFailure = failures.find((f) => f.lineId === line.id && nowMs >= f.start && nowMs < f.start + f.durationMin * MIN)
  if (activeFailure) {
    return { state: 'down', job: null, failure: activeFailure, detail: activeFailure.reason }
  }

  const current = items.find((j) => nowMs >= j.start && nowMs < j.end)
  if (current) {
    const product = current.productCode
    const progress = Math.min(1, Math.max(0, (nowMs - current.start) / Math.max(1, current.end - current.start)))
    return { state: 'running', job: current, progress, detail: product }
  }

  const next = items.filter((j) => j.start > nowMs).sort((a, b) => a.start - b.start)[0]
  if (next && next.changeoverMin > 0 && nowMs >= next.start - next.changeoverMin * MIN) {
    return { state: 'changeover', job: next, detail: `to ${next.productCode}` }
  }

  const dateKey = schedule?.dateKey
  if (dateKey) {
    const brk = breakWindows(line, dateKey).find((w) => nowMs >= w.start && nowMs < w.end)
    if (brk) return { state: 'break', job: next ?? null, detail: brk.breakName }
  }

  return { state: 'idle', job: next ?? null, detail: next ? `next ${next.productCode}` : 'no jobs left' }
}

export function scheduleTotals(items) {
  const planned = items.reduce((a, j) => a + j.quantity, 0)
  const produced = items.reduce((a, j) => a + (j.produced || 0), 0)
  const changeover = items.reduce((a, j) => a + (j.changeoverMin || 0), 0)
  const runMin = items.reduce((a, j) => a + (j.end - j.start) / MIN, 0)
  return { planned, produced, changeover, runMin, jobs: items.length }
}
