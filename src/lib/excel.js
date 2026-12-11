// Excel import / export helpers built on SheetJS.
import * as XLSX from 'xlsx'

const MATRIX_SHEET = 'Changeover matrix'
const PRODUCTS_SHEET = 'Products'
const FAMILIES_SHEET = 'Families'
const LINES_SHEET = 'Lines'
const SHIFTS_SHEET = 'Shifts'
const BREAKS_SHEET = 'Breaks'

function autoWidth(rows) {
  if (!rows.length) return []
  const keys = Object.keys(rows[0])
  return keys.map((k) => ({
    wch: Math.min(42, Math.max(k.length + 2, ...rows.map((r) => String(r[k] ?? '').length + 2))),
  }))
}

function sheetFromRows(rows) {
  const ws = XLSX.utils.json_to_sheet(rows)
  ws['!cols'] = autoWidth(rows)
  return ws
}

export function exportWorkbook({ families, products, matrix, lines }) {
  const wb = XLSX.utils.book_new()

  const familyRows = families.map((f) => ({ 'Family ID': f.id, 'Family name': f.name, Colour: f.color }))
  XLSX.utils.book_append_sheet(wb, sheetFromRows(familyRows), FAMILIES_SHEET)

  const productRows = products.map((p) => ({
    'Product code': p.code,
    Description: p.name,
    'Family ID': p.familyId,
    'Family name': families.find((f) => f.id === p.familyId)?.name ?? '',
    'Output per hour': p.outputPerHour,
  }))
  XLSX.utils.book_append_sheet(wb, sheetFromRows(productRows), PRODUCTS_SHEET)

  const matrixRows = families.map((from) => {
    const row = { From: from.name, 'From ID': from.id }
    families.forEach((to) => {
      row[to.name] = from.id === to.id ? 0 : matrix?.[from.id]?.[to.id] ?? 0
    })
    return row
  })
  XLSX.utils.book_append_sheet(wb, sheetFromRows(matrixRows), MATRIX_SHEET)

  const lineRows = lines.map((l) => ({
    'Line ID': l.id,
    'Line name': l.name,
    'Line code': l.code,
    'Base workers': l.baseWorkers,
  }))
  XLSX.utils.book_append_sheet(wb, sheetFromRows(lineRows), LINES_SHEET)

  const shiftRows = lines.flatMap((l) =>
    l.shifts.map((s) => ({
      'Line code': l.code,
      Shift: s.name,
      Start: s.start,
      End: s.end,
      Workers: s.workers,
    })),
  )
  XLSX.utils.book_append_sheet(wb, sheetFromRows(shiftRows), SHIFTS_SHEET)

  const breakRows = lines.flatMap((l) =>
    l.breaks.map((b) => ({
      'Line code': l.code,
      Break: b.name,
      Start: b.start,
      'Duration (min)': b.duration,
    })),
  )
  XLSX.utils.book_append_sheet(wb, sheetFromRows(breakRows), BREAKS_SHEET)

  const stamp = new Date().toISOString().slice(0, 10)
  XLSX.writeFile(wb, `scheduling-master-data-${stamp}.xlsx`)
}

export function exportTemplate() {
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(
    wb,
    sheetFromRows([{ 'Family ID': 'fam_example', 'Family name': 'Example family', Colour: '#ed071b' }]),
    FAMILIES_SHEET,
  )
  XLSX.utils.book_append_sheet(
    wb,
    sheetFromRows([{ 'Product code': 'EXA-100', Description: 'Example product', 'Family ID': 'fam_example', 'Output per hour': 40 }]),
    PRODUCTS_SHEET,
  )
  XLSX.utils.book_append_sheet(
    wb,
    sheetFromRows([{ From: 'Example family', 'From ID': 'fam_example', 'Example family': 0 }]),
    MATRIX_SHEET,
  )
  XLSX.writeFile(wb, 'scheduling-import-template.xlsx')
}

function readSheet(wb, name) {
  const ws = wb.Sheets[name]
  if (!ws) return []
  return XLSX.utils.sheet_to_json(ws, { defval: '' })
}

const norm = (v) => String(v ?? '').trim()
const num = (v) => {
  const n = Number(String(v).replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}

// Parses an uploaded workbook and returns a normalised payload.
export function parseWorkbook(arrayBuffer) {
  const wb = XLSX.read(arrayBuffer, { type: 'array' })

  const families = readSheet(wb, FAMILIES_SHEET)
    .map((r) => ({
      id: norm(r['Family ID']) || `fam_${norm(r['Family name']).toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      name: norm(r['Family name']),
      color: norm(r.Colour) || '#60606c',
    }))
    .filter((f) => f.name)

  const products = readSheet(wb, PRODUCTS_SHEET)
    .map((r) => ({
      code: norm(r['Product code']).toUpperCase(),
      name: norm(r.Description),
      familyId: norm(r['Family ID']),
      familyName: norm(r['Family name']),
      outputPerHour: Math.max(1, Math.round(num(r['Output per hour']))),
    }))
    .filter((p) => p.code)

  const matrixRows = readSheet(wb, MATRIX_SHEET)
  const lines = readSheet(wb, LINES_SHEET)
    .map((r) => ({
      id: norm(r['Line ID']) || `line_${norm(r['Line code']).toLowerCase()}`,
      name: norm(r['Line name']),
      code: norm(r['Line code']),
      baseWorkers: Math.max(1, Math.round(num(r['Base workers']))),
    }))
    .filter((l) => l.name || l.code)

  const shifts = readSheet(wb, SHIFTS_SHEET).map((r) => ({
    lineCode: norm(r['Line code']),
    name: norm(r.Shift) || 'Shift',
    start: norm(r.Start) || '06:00',
    end: norm(r.End) || '14:00',
    workers: Math.max(1, Math.round(num(r.Workers))),
  }))

  const breaks = readSheet(wb, BREAKS_SHEET).map((r) => ({
    lineCode: norm(r['Line code']),
    name: norm(r.Break) || 'Break',
    start: norm(r.Start) || '12:00',
    duration: Math.max(1, Math.round(num(r['Duration (min)']))),
  }))

  return { families, products, matrixRows, lines, shifts, breaks }
}

export const SHEET_NAMES = {
  MATRIX_SHEET,
  PRODUCTS_SHEET,
  FAMILIES_SHEET,
  LINES_SHEET,
  SHIFTS_SHEET,
  BREAKS_SHEET,
}
