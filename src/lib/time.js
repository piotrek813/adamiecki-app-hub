// Shared helpers: time math, formatting and small utilities.

export const MIN = 60 * 1000
export const HOUR = 60 * MIN
export const DAY = 24 * HOUR

export const pad = (n) => String(n).padStart(2, '0')

export function toHM(ms) {
  const d = new Date(ms)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function toDateKey(ms) {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function fromDateKey(key) {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d, 0, 0, 0, 0).getTime()
}

export function addDaysKey(key, days) {
  return toDateKey(fromDateKey(key) + days * DAY)
}

export function weekdayShort(ms) {
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(ms).getDay()]
}

export function dateLabel(key) {
  const ms = fromDateKey(key)
  return `${weekdayShort(ms)} ${new Date(ms).getDate()}.${pad(new Date(ms).getMonth() + 1)}.`
}

export function parseHM(str) {
  const [h, m] = String(str).split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

export function minutesToHM(mins) {
  const m = Math.round(mins)
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`
}

export function durationLabel(mins) {
  const m = Math.max(0, Math.round(mins))
  const h = Math.floor(m / 60)
  return h > 0 ? `${h} h ${pad(m % 60)} min` : `${m} min`
}

export function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v))
}

export function uid(prefix = 'id') {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`
}

export function sum(arr, fn = (x) => x) {
  return arr.reduce((acc, x) => acc + fn(x), 0)
}

export function cx(...parts) {
  return parts.filter(Boolean).join(' ')
}

// Deterministic pseudo random generator so seeded demo data is stable.
export function seededRandom(seed) {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

export const STATUS_META = {
  running: { label: 'Running', bg: '#e8f9e7', fg: '#084f06' },
  changeover: { label: 'Changeover', bg: '#fff7e6', fg: '#664400' },
  break: { label: 'Break', bg: '#edf8fe', fg: '#1c4a61' },
  idle: { label: 'Idle', bg: '#f5f5f7', fg: '#60606c' },
  down: { label: 'Failure', bg: '#fdebec', fg: '#630304' },
  done: { label: 'Completed', bg: '#e8f9e7', fg: '#084f06' },
  planned: { label: 'Planned', bg: '#edf8fe', fg: '#1c4a61' },
}
