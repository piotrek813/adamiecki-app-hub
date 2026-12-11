import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../lib/api'
import { useAuth } from './AuthContext'
import { todayKey } from '../lib/seed'
import { uid } from '../lib/time'

const AppContext = createContext(null)

const EMPTY = {
  users: [],
  families: [],
  products: [],
  matrix: {},
  lines: [],
  schedules: {},
  failures: [],
}

// Normalises the API payload into the shape the views expect.
function normalise(state) {
  return {
    users: state.users ?? [],
    families: state.families ?? [],
    products: state.products ?? [],
    matrix: state.matrix ?? {},
    lines: (state.lines ?? []).map((l) => ({
      ...l,
      baseWorkers: l.base_workers ?? l.baseWorkers ?? 5,
      shifts: (l.shifts ?? []).map((s) => ({
        id: s.id,
        name: s.name,
        start: s.start_time ?? s.start,
        end: s.end_time ?? s.end,
        workers: s.workers,
      })),
      breaks: (l.breaks ?? []).map((b) => ({
        id: b.id,
        name: b.name,
        start: b.start_time ?? b.start,
        duration: b.duration_min ?? b.duration,
      })),
    })),
    schedules: Object.fromEntries(
      Object.entries(state.schedules ?? {}).map(([lineId, sched]) => [
        lineId,
        {
          dateKey: sched.dateKey ?? sched.date_key,
          updatedAt: sched.updatedAt ?? sched.updated_at,
          items: (sched.items ?? []).map((j) => ({
            id: j.id,
            productCode: j.productCode ?? j.product_code,
            familyId: j.familyId ?? j.family_id,
            quantity: j.quantity,
            start: j.start ?? j.start_ms,
            end: j.end ?? j.end_ms,
            status: j.status,
            produced: j.produced,
            changeoverFrom: j.changeoverFrom ?? j.changeover_from,
            changeoverMin: j.changeoverMin ?? j.changeover_min ?? 0,
          })),
        },
      ]),
    ),
    failures: (state.failures ?? []).map((f) => ({
      id: f.id,
      lineId: f.lineId ?? f.line_id,
      jobId: f.jobId ?? f.job_id,
      start: f.start ?? f.start_ms,
      durationMin: f.durationMin ?? f.duration_min,
      reason: f.reason,
      note: f.note,
      reportedBy: f.reportedBy ?? f.reported_by,
    })),
  }
}

const toApiLine = (line) => ({
  id: line.id,
  name: line.name,
  code: line.code,
  baseWorkers: line.baseWorkers,
  shifts: line.shifts.map((s) => ({ id: s.id, name: s.name, start: s.start, end: s.end, workers: s.workers })),
  breaks: line.breaks.map((b) => ({ id: b.id, name: b.name, start: b.start, duration: b.duration })),
})

export function AppProvider({ children }) {
  const { user, status: authStatus, refreshUser } = useAuth()
  const [data, setData] = useState(EMPTY)
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState(null)
  const [dateKey, setDateKey] = useState(() => todayKey())
  const [now, setNow] = useState(() => Date.now())
  const dataRef = useRef(data)
  dataRef.current = data
  const retryRef = useRef(0)

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000)
    return () => clearInterval(t)
  }, [])

  const load = useCallback(async () => {
    try {
      setStatus((s) => (s === 'ready' ? s : 'loading'))
      const state = await api.getState()
      setData(normalise(state))
      setStatus('ready')
      setError(null)
    } catch (e) {
      setStatus('error')
      setError(e.message)
      if (retryRef.current < 4) {
        retryRef.current += 1
        setTimeout(() => load(), 1500 * retryRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (authStatus === 'authenticated') load()
    if (authStatus === 'anonymous') {
      setData(EMPTY)
      setStatus('loading')
    }
  }, [authStatus, load])

  const run = useCallback(async (fn, onSuccess) => {
    try {
      const result = await fn()
      if (onSuccess) onSuccess(result)
      setError(null)
      return result
    } catch (e) {
      setError(e.message)
      return null
    }
  }, [])

  // ---- master data --------------------------------------------------------
  const persistMaster = useCallback(
    (next) =>
      run(
        () => api.saveMasterData({ families: next.families, products: next.products, matrix: next.matrix, lines: next.lines.map(toApiLine) }),
        (state) => setData(normalise(state)),
      ),
    [run],
  )

  const updateLine = useCallback(
    (lineId, patch) => {
      const next = { ...dataRef.current, lines: dataRef.current.lines.map((l) => (l.id === lineId ? { ...l, ...patch } : l)) }
      setData(next)
      persistMaster(next)
    },
    [persistMaster],
  )

  const addLine = useCallback(() => {
    const stamp = Date.now()
    const n = dataRef.current.lines.length + 1
    const line = {
      id: `line_${stamp}`,
      name: `New Line ${n}`,
      code: `L-0${n}`,
      baseWorkers: 5,
      shifts: [
        { id: `sh_${stamp}_1`, name: 'Day', start: '06:00', end: '14:00', workers: 5 },
        { id: `sh_${stamp}_2`, name: 'Evening', start: '14:00', end: '22:00', workers: 4 },
      ],
      breaks: [{ id: `br_${stamp}`, name: 'Lunch', start: '10:00', duration: 30 }],
    }
    const next = { ...dataRef.current, lines: [...dataRef.current.lines, line] }
    setData(next)
    persistMaster(next)
  }, [persistMaster])

  const removeLine = useCallback(
    (lineId) => {
      const schedules = { ...dataRef.current.schedules }
      delete schedules[lineId]
      const next = {
        ...dataRef.current,
        lines: dataRef.current.lines.filter((l) => l.id !== lineId),
        schedules,
        failures: dataRef.current.failures.filter((f) => f.lineId !== lineId),
      }
      setData(next)
      persistMaster(next)
    },
    [persistMaster],
  )

  const addFamily = useCallback(
    (family) => {
      const matrix = { ...dataRef.current.matrix, [family.id]: {} }
      dataRef.current.families.forEach((f) => {
        matrix[f.id] = { ...(matrix[f.id] || {}), [family.id]: matrix[f.id]?.[family.id] ?? 60 }
        matrix[family.id][f.id] = matrix[family.id]?.[f.id] ?? 60
      })
      matrix[family.id][family.id] = 0
      const next = { ...dataRef.current, families: [...dataRef.current.families, family], matrix }
      setData(next)
      persistMaster(next)
    },
    [persistMaster],
  )

  const updateFamily = useCallback(
    (id, patch) => {
      const next = { ...dataRef.current, families: dataRef.current.families.map((f) => (f.id === id ? { ...f, ...patch } : f)) }
      setData(next)
      persistMaster(next)
    },
    [persistMaster],
  )

  const removeFamily = useCallback(
    (id) => {
      if (dataRef.current.families.length <= 1) return
      const matrix = { ...dataRef.current.matrix }
      delete matrix[id]
      Object.keys(matrix).forEach((k) => {
        const row = { ...matrix[k] }
        delete row[id]
        matrix[k] = row
      })
      const next = {
        ...dataRef.current,
        families: dataRef.current.families.filter((f) => f.id !== id),
        products: dataRef.current.products.filter((p) => p.familyId !== id),
        matrix,
      }
      setData(next)
      persistMaster(next)
    },
    [persistMaster],
  )

  const setMatrixValue = useCallback(
    (fromId, toId, minutes) => {
      const next = {
        ...dataRef.current,
        matrix: { ...dataRef.current.matrix, [fromId]: { ...(dataRef.current.matrix[fromId] || {}), [toId]: Number(minutes) || 0 } },
      }
      setData(next)
      persistMaster(next)
    },
    [persistMaster],
  )

  const updateProduct = useCallback(
    (code, patch) => {
      const next = { ...dataRef.current, products: dataRef.current.products.map((p) => (p.code === code ? { ...p, ...patch } : p)) }
      setData(next)
      persistMaster(next)
    },
    [persistMaster],
  )

  const addProduct = useCallback(
    (product) => {
      const next = { ...dataRef.current, products: [...dataRef.current.products, product] }
      setData(next)
      persistMaster(next)
    },
    [persistMaster],
  )

  const removeProduct = useCallback(
    (code) => {
      const next = { ...dataRef.current, products: dataRef.current.products.filter((p) => p.code !== code) }
      setData(next)
      persistMaster(next)
    },
    [persistMaster],
  )

  const importMasterData = useCallback(
    (payload) => {
      const current = dataRef.current
      const families = payload.families.length ? payload.families : current.families
      const familyByName = new Map(families.map((f) => [f.name.toLowerCase(), f.id]))
      const familyIds = new Set(families.map((f) => f.id))

      const products = payload.products.length
        ? payload.products.map((p) => ({
            code: p.code,
            name: p.name || p.code,
            familyId: familyIds.has(p.familyId) ? p.familyId : familyByName.get(p.familyName.toLowerCase()) ?? families[0].id,
            outputPerHour: p.outputPerHour,
          }))
        : current.products

      const matrix = { ...current.matrix }
      families.forEach((f) => {
        matrix[f.id] = { ...(matrix[f.id] || {}) }
        families.forEach((g) => {
          if (f.id === g.id) matrix[f.id][g.id] = 0
          else if (matrix[f.id][g.id] === undefined) matrix[f.id][g.id] = 60
        })
      })
      payload.matrixRows.forEach((row) => {
        const fromId = familyIds.has(row['From ID'])
          ? row['From ID']
          : families.find((f) => f.name.toLowerCase() === String(row.From ?? '').toLowerCase())?.id
        if (!fromId) return
        families.forEach((to) => {
          const raw = row[to.name]
          if (raw !== undefined && raw !== '' && fromId !== to.id) matrix[fromId][to.id] = Number(raw) || 0
        })
      })

      let lines = current.lines
      if (payload.lines.length) {
        lines = payload.lines.map((l) => {
          const existing = current.lines.find((x) => x.code === l.code || x.id === l.id)
          const shifts = payload.shifts
            .filter((sh) => sh.lineCode === l.code)
            .map((sh) => ({ id: uid('sh'), name: sh.name, start: sh.start, end: sh.end, workers: sh.workers }))
          const breaks = payload.breaks
            .filter((b) => b.lineCode === l.code)
            .map((b) => ({ id: uid('br'), name: b.name, start: b.start, duration: b.duration }))
          return {
            id: existing?.id ?? l.id,
            name: l.name || l.code,
            code: l.code,
            baseWorkers: l.baseWorkers,
            shifts: shifts.length ? shifts : existing?.shifts ?? [],
            breaks: breaks.length ? breaks : existing?.breaks ?? [],
          }
        })
      }

      const next = { ...current, families, products, matrix, lines }
      setData(next)
      persistMaster(next)
    },
    [persistMaster],
  )

  // ---- accounts -----------------------------------------------------------
  const createUser = useCallback(
    (account) =>
      run(
        () => api.createUser(account),
        (users) => setData((d) => ({ ...d, users })),
      ),
    [run],
  )

  const updateUser = useCallback(
    (id, patch) =>
      run(
        () => api.updateUser(id, patch),
        (users) => {
          setData((d) => ({ ...d, users }))
          if (id === user?.id) refreshUser()
        },
      ),
    [run, refreshUser, user?.id],
  )

  const resetUserPassword = useCallback((id) => run(() => api.resetUserPassword(id)), [run])

  const removeUser = useCallback(
    (id) =>
      run(
        () => api.removeUser(id),
        (users) => setData((d) => ({ ...d, users })),
      ),
    [run],
  )

  // ---- schedules ----------------------------------------------------------
  const saveSchedule = useCallback(
    (lineId, items, scheduleDate) =>
      run(
        () => api.saveSchedule(lineId, scheduleDate, items),
        (schedules) => setData((d) => ({ ...d, schedules: normalise({ schedules }).schedules })),
      ),
    [run],
  )

  const reportProduction = useCallback(
    (lineId, jobId, produced) =>
      run(
        () => api.reportProduction(lineId, jobId, produced),
        (schedules) => setData((d) => ({ ...d, schedules: normalise({ schedules }).schedules })),
      ),
    [run],
  )

  const addFailure = useCallback(
    (failure) =>
      run(
        () => api.addFailure(failure),
        (failures) => setData((d) => ({ ...d, failures: normalise({ failures }).failures })),
      ),
    [run],
  )

  const removeFailure = useCallback(
    (id) =>
      run(
        () => api.removeFailure(id),
        (failures) => setData((d) => ({ ...d, failures: normalise({ failures }).failures })),
      ),
    [run],
  )

  const resetDemo = useCallback(
    () =>
      run(
        () => api.reset(),
        (state) => setData(normalise(state)),
      ),
    [run],
  )

  const value = useMemo(
    () => ({
      ...data,
      user,
      now,
      dateKey,
      status,
      error,
      reload: load,
      setDateKey,
      createUser,
      updateUser,
      resetUserPassword,
      removeUser,
      updateLine,
      addLine,
      removeLine,
      addFamily,
      updateFamily,
      removeFamily,
      setMatrixValue,
      updateProduct,
      addProduct,
      removeProduct,
      importMasterData,
      saveSchedule,
      reportProduction,
      addFailure,
      removeFailure,
      resetDemo,
    }),
    [
      data,
      user,
      now,
      dateKey,
      status,
      error,
      load,
      createUser,
      updateUser,
      resetUserPassword,
      removeUser,
      updateLine,
      addLine,
      removeLine,
      addFamily,
      updateFamily,
      removeFamily,
      setMatrixValue,
      updateProduct,
      addProduct,
      removeProduct,
      importMasterData,
      saveSchedule,
      reportProduction,
      addFailure,
      removeFailure,
      resetDemo,
    ],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used inside AppProvider')
  return ctx
}
