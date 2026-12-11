// Seed data for the scheduling studio: product families, product codes,
// changeover matrix, lines with shifts/breaks/workers and demo schedules.
import { DAY, fromDateKey, toDateKey, uid } from './time'

export const FAMILIES = [
  { id: 'fam_hydro', name: 'Hydraulic Pumps', color: '#ed071b' },
  { id: 'fam_valve', name: 'Valves', color: '#1c4a61' },
  { id: 'fam_heat', name: 'Heat Exchangers', color: '#664400' },
  { id: 'fam_motor', name: 'Electric Motors', color: '#084f06' },
]

export const PRODUCTS = [
  { code: 'HYD-101', name: 'Hydraulic pump 12 cc', familyId: 'fam_hydro', outputPerHour: 48 },
  { code: 'HYD-204', name: 'Hydraulic pump 25 cc', familyId: 'fam_hydro', outputPerHour: 36 },
  { code: 'HYD-330', name: 'Hydraulic pump 45 cc', familyId: 'fam_hydro', outputPerHour: 24 },
  { code: 'VAL-110', name: 'Solenoid valve 2/2', familyId: 'fam_valve', outputPerHour: 120 },
  { code: 'VAL-220', name: 'Proportional valve', familyId: 'fam_valve', outputPerHour: 60 },
  { code: 'VAL-305', name: 'Check valve DN20', familyId: 'fam_valve', outputPerHour: 150 },
  { code: 'HEX-410', name: 'Plate heat exchanger M6', familyId: 'fam_heat', outputPerHour: 18 },
  { code: 'HEX-520', name: 'Plate heat exchanger M10', familyId: 'fam_heat', outputPerHour: 12 },
  { code: 'MOT-610', name: 'Motor 2.2 kW', familyId: 'fam_motor', outputPerHour: 30 },
  { code: 'MOT-720', name: 'Motor 5.5 kW', familyId: 'fam_motor', outputPerHour: 20 },
]

// Changeover minutes between families (from -> to). Same family = 0.
export const CHANGEOVER = {
  fam_hydro: { fam_hydro: 0, fam_valve: 45, fam_heat: 75, fam_motor: 60 },
  fam_valve: { fam_hydro: 50, fam_valve: 0, fam_heat: 65, fam_motor: 55 },
  fam_heat: { fam_hydro: 80, fam_valve: 70, fam_heat: 0, fam_motor: 90 },
  fam_motor: { fam_hydro: 55, fam_valve: 50, fam_heat: 85, fam_motor: 0 },
}

export const FAILURE_REASONS = [
  'Tool wear',
  'Material shortage',
  'Machine fault',
  'Quality deviation',
  'Operator absence',
  'Changeover overrun',
]

const shift = (id, name, start, end, workers) => ({ id, name, start, end, workers })

export function makeLine(overrides) {
  return {
    id: uid('line'),
    name: 'New line',
    code: 'L-00',
    baseWorkers: 6,
    shifts: [
      shift(uid('sh'), 'Day', '06:00', '14:00', 6),
      shift(uid('sh'), 'Evening', '14:00', '22:00', 5),
      shift(uid('sh'), 'Night', '22:00', '06:00', 4),
    ],
    breaks: [
      { id: uid('br'), name: 'Lunch', start: '10:00', duration: 30 },
      { id: uid('br'), name: 'Dinner', start: '18:00', duration: 30 },
    ],
    ...overrides,
  }
}

export const LINES = [
  makeLine({
    id: 'line_a',
    name: 'Assembly Line A',
    code: 'L-01',
    baseWorkers: 8,
    shifts: [
      shift('sh_a1', 'Day', '06:00', '14:00', 8),
      shift('sh_a2', 'Evening', '14:00', '22:00', 7),
      shift('sh_a3', 'Night', '22:00', '06:00', 5),
    ],
    breaks: [
      { id: 'br_a1', name: 'Lunch', start: '10:00', duration: 30 },
      { id: 'br_a2', name: 'Dinner', start: '18:00', duration: 30 },
      { id: 'br_a3', name: 'Night break', start: '02:00', duration: 20 },
    ],
  }),
  makeLine({
    id: 'line_b',
    name: 'Valve Line B',
    code: 'L-02',
    baseWorkers: 6,
    shifts: [
      shift('sh_b1', 'Day', '06:00', '14:00', 6),
      shift('sh_b2', 'Evening', '14:00', '22:00', 6),
    ],
    breaks: [
      { id: 'br_b1', name: 'Lunch', start: '11:00', duration: 30 },
      { id: 'br_b2', name: 'Dinner', start: '19:00', duration: 30 },
    ],
  }),
  makeLine({
    id: 'line_c',
    name: 'Heat Exchanger Line C',
    code: 'L-03',
    baseWorkers: 5,
    shifts: [
      shift('sh_c1', 'Day', '07:00', '15:00', 5),
      shift('sh_c2', 'Evening', '15:00', '23:00', 4),
    ],
    breaks: [
      { id: 'br_c1', name: 'Lunch', start: '11:30', duration: 30 },
      { id: 'br_c2', name: 'Dinner', start: '19:30', duration: 30 },
    ],
  }),
]

export const USERS = [
  { id: 'u_piotr', name: 'Piotr Smolinski', role: 'admin', initials: 'PS', title: 'Production Engineering', email: 'piotr.smolinski@danfoss.com', line: null },
]

export const ROLE_LABEL = {
  admin: 'Administrator',
  planner: 'Production Planner',
  operator: 'Operator',
  viewer: 'Viewer',
}

// ---- Demo schedule generation -------------------------------------------
// Builds a realistic "today" schedule for each line: a few completed jobs,
// one running job and planned jobs for the rest of the day.

function at(dateKey, hm) {
  const [h, m] = hm.split(':').map(Number)
  return fromDateKey(dateKey) + h * 3600000 + m * 60000
}

export function buildDemoSchedules(dateKey) {
  const schedules = {}
  const plans = {
    line_a: [
      { code: 'HYD-101', qty: 380, start: '06:00' },
      { code: 'HYD-204', qty: 260, start: '14:00' },
      { code: 'VAL-110', qty: 900, start: '22:00' },
    ],
    line_b: [
      { code: 'VAL-110', qty: 950, start: '06:00' },
      { code: 'VAL-220', qty: 420, start: '14:00' },
    ],
    line_c: [
      { code: 'HEX-410', qty: 130, start: '07:00' },
      { code: 'HEX-520', qty: 90, start: '15:00' },
    ],
  }

  Object.entries(plans).forEach(([lineId, jobs]) => {
    let cursor = at(dateKey, jobs[0].start)
    const items = jobs.map((job, idx) => {
      const product = PRODUCTS.find((p) => p.code === job.code)
      const durationMin = Math.round((job.qty / product.outputPerHour) * 60)
      const start = cursor
      const end = start + durationMin * 60000
      cursor = end + 30 * 60000
      return {
        id: uid('job'),
        productCode: job.code,
        familyId: product.familyId,
        quantity: job.qty,
        start,
        end,
        status: idx === 0 ? 'done' : idx === 1 ? 'running' : 'planned',
        produced: idx === 0 ? job.qty : idx === 1 ? Math.round(job.qty * 0.42) : 0,
        changeoverFrom: idx === 0 ? null : jobs[idx - 1].code,
        changeoverMin: idx === 0 ? 0 : 30,
      }
    })
    schedules[lineId] = { dateKey, items, updatedAt: Date.now() }
  })

  return schedules
}

export function buildDemoFailures(dateKey) {
  return [
    {
      id: uid('fail'),
      lineId: 'line_a',
      jobId: null,
      start: at(dateKey, '08:12'),
      durationMin: 25,
      reason: 'Tool wear',
      note: 'Insert replaced on station 3',
      reportedBy: 'Ali Yilmaz',
    },
    {
      id: uid('fail'),
      lineId: 'line_b',
      jobId: null,
      start: at(dateKey, '09:40'),
      durationMin: 12,
      reason: 'Material shortage',
      note: 'Waiting for valve bodies from warehouse',
      reportedBy: 'Ali Yilmaz',
    },
  ]
}

export function todayKey() {
  return toDateKey(Date.now())
}

export const DEMO_DATE_OFFSET = 0
export const DAY_MS = DAY
