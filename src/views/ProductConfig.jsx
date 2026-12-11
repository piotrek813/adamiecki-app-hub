import { useRef, useState } from 'react'
import { ArrowRight, Download, FileSpreadsheet, Grid3x3, Plus, Trash2, Upload } from 'lucide-react'
import { useApp } from '../state/AppContext'
import { Badge, Card, Field, SectionTitle } from '../components/ui'
import { exportTemplate, exportWorkbook, parseWorkbook } from '../lib/excel'
import { uid } from '../lib/time'

const PALETTE = ['#ed071b', '#1c4a61', '#664400', '#084f06', '#5b2a86', '#0b6e6e', '#8a4b08', '#313135']

export default function ProductConfig() {
  const {
    families,
    products,
    matrix,
    lines,
    setMatrixValue,
    updateProduct,
    addProduct,
    removeProduct,
    addFamily,
    updateFamily,
    removeFamily,
    importMasterData,
  } = useApp()

  const [draft, setDraft] = useState({ code: '', name: '', familyId: families[0]?.id ?? '', outputPerHour: 30 })
  const [familyDraft, setFamilyDraft] = useState({ name: '', color: PALETTE[families.length % PALETTE.length] })
  const [importMsg, setImportMsg] = useState(null)
  const fileRef = useRef(null)

  const familyById = (id) => families.find((f) => f.id === id)

  const submitProduct = (e) => {
    e.preventDefault()
    const code = draft.code.trim().toUpperCase()
    if (!code || !draft.name.trim()) return
    if (products.some((p) => p.code === code)) return
    addProduct({
      code,
      name: draft.name.trim(),
      familyId: draft.familyId,
      outputPerHour: Math.max(1, Number(draft.outputPerHour) || 1),
    })
    setDraft({ code: '', name: '', familyId: draft.familyId, outputPerHour: 30 })
  }

  const submitFamily = (e) => {
    e.preventDefault()
    const name = familyDraft.name.trim()
    if (!name) return
    if (families.some((f) => f.name.toLowerCase() === name.toLowerCase())) {
      setImportMsg({ tone: 'error', text: `Family "${name}" already exists.` })
      return
    }
    addFamily({ id: uid('fam'), name, color: familyDraft.color })
    setFamilyDraft({ name: '', color: PALETTE[(families.length + 1) % PALETTE.length] })
    setImportMsg({ tone: 'success', text: `Family "${name}" created with default 60 min changeovers.` })
  }

  const handleFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const buffer = await file.arrayBuffer()
      const payload = parseWorkbook(buffer)
      if (!payload.families.length && !payload.products.length && !payload.lines.length) {
        setImportMsg({ tone: 'error', text: 'No recognised sheets found. Use the template as a starting point.' })
        return
      }
      importMasterData(payload)
      setImportMsg({
        tone: 'success',
        text: `Imported ${payload.families.length} families, ${payload.products.length} product codes, ${payload.lines.length} lines and ${payload.matrixRows.length} matrix rows from ${file.name}.`,
      })
    } catch {
      setImportMsg({ tone: 'error', text: 'The file could not be read. Upload a valid .xlsx workbook.' })
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const cellTone = (v) => {
    if (v === 0) return { bg: '#f5f5f7', fg: '#a7a8b1' }
    if (v <= 45) return { bg: '#e8f9e7', fg: '#084f06' }
    if (v <= 70) return { bg: '#fff7e6', fg: '#664400' }
    return { bg: '#fdebec', fg: '#630304' }
  }

  return (
    <div className="space-y-4">
      <Card>
        <SectionTitle
          icon={FileSpreadsheet}
          title="Excel import & export"
          subtitle="Move families, product codes, the changeover matrix and line setup between Excel and the tool."
          right={<Badge tone="info">.xlsx</Badge>}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="app-btn app-btn-primary" onClick={() => exportWorkbook({ families, products, matrix, lines })}>
            <Download size={14} /> Export to Excel
          </button>
          <button type="button" className="app-btn" onClick={() => fileRef.current?.click()}>
            <Upload size={14} /> Import from Excel
          </button>
          <button type="button" className="app-btn" onClick={exportTemplate}>
            <FileSpreadsheet size={14} /> Download template
          </button>
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleFile} />
        </div>
        {importMsg && (
          <p
            className="!m-0 mt-3 rounded-[8px] px-3 py-2 text-[12px] font-semibold"
            style={{ background: importMsg.tone === 'success' ? '#e8f9e7' : '#fdebec', color: importMsg.tone === 'success' ? '#084f06' : '#630304' }}
          >
            {importMsg.text}
          </p>
        )}
        <p className="!m-0 mt-2 text-[11px] text-[#60606c]">
          Sheets: Families, Products, Changeover matrix, Lines, Shifts, Breaks. Importing replaces families, products and lines with the workbook content.
        </p>
      </Card>

      <Card>
        <SectionTitle icon={Grid3x3} title="Product families" subtitle="Create families and pick their colour used across the planner and Gantt." />
        <form onSubmit={submitFamily} className="mb-3 grid gap-3 rounded-[12px] border border-[#dedfe3] bg-[#fafafb] p-3 sm:grid-cols-[1fr_150px_auto]">
          <Field label="Family name">
            <input className="app-input" placeholder="Gearboxes" value={familyDraft.name} onChange={(e) => setFamilyDraft({ ...familyDraft, name: e.target.value })} />
          </Field>
          <Field label="Colour">
            <div className="flex items-center gap-2">
              <input
                type="color"
                className="h-[36px] w-[46px] cursor-pointer rounded-[8px] border border-[#cacbd1] bg-white p-0.5"
                value={familyDraft.color}
                onChange={(e) => setFamilyDraft({ ...familyDraft, color: e.target.value })}
                aria-label="Family colour"
              />
              <div className="flex flex-wrap gap-1">
                {PALETTE.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setFamilyDraft({ ...familyDraft, color: c })}
                    className="h-4 w-4 rounded-[4px] border"
                    style={{ background: c, borderColor: familyDraft.color === c ? '#1f1f23' : 'transparent' }}
                    aria-label={`Use colour ${c}`}
                  />
                ))}
              </div>
            </div>
          </Field>
          <div className="flex items-end">
            <button type="submit" className="app-btn app-btn-primary w-full">
              <Plus size={14} /> Add family
            </button>
          </div>
        </form>
        <div className="flex flex-wrap gap-2">
          {families.map((f) => (
            <div key={f.id} className="flex items-center gap-2 rounded-[10px] border border-[#dedfe3] bg-white px-2.5 py-1.5">
              <input
                type="color"
                className="h-5 w-5 cursor-pointer rounded-[4px] border-0 bg-transparent p-0"
                value={f.color}
                onChange={(e) => updateFamily(f.id, { color: e.target.value })}
                aria-label={`Colour for ${f.name}`}
              />
              <input
                className="app-input !min-h-[26px] !w-[150px] !border-transparent !px-1 !text-[12px] !font-semibold"
                value={f.name}
                onChange={(e) => updateFamily(f.id, { name: e.target.value })}
              />
              <span className="text-[10.5px] text-[#60606c]">{products.filter((p) => p.familyId === f.id).length} codes</span>
              <button
                type="button"
                className="app-btn app-btn-sm !min-h-[24px] !px-1.5"
                onClick={() => removeFamily(f.id)}
                disabled={families.length <= 1}
                title="Remove family and its product codes"
              >
                <Trash2 size={11} />
              </button>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <SectionTitle
          icon={Grid3x3}
          title="Changeover matrix between families"
          subtitle="Minutes required to switch a line from the row family to the column family. Diagonal is always zero."
          right={<Badge tone="info">Used by the auto-optimizer</Badge>}
        />
        <div className="app-scroll">
          <table className="app-table">
            <thead>
              <tr>
                <th className="!bg-white">
                  <span className="inline-flex items-center gap-1 text-[#60606c]">
                    From <ArrowRight size={11} /> To
                  </span>
                </th>
                {families.map((f) => (
                  <th key={f.id} className="!text-center">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block h-2 w-2 rounded-full" style={{ background: f.color }} />
                      {f.name}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {families.map((from) => (
                <tr key={from.id}>
                  <td className="font-semibold">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block h-2 w-2 rounded-full" style={{ background: from.color }} />
                      {from.name}
                    </span>
                  </td>
                  {families.map((to) => {
                    const value = from.id === to.id ? 0 : matrix?.[from.id]?.[to.id] ?? 0
                    const tone = cellTone(value)
                    return (
                      <td key={to.id} className="!text-center">
                        {from.id === to.id ? (
                          <span className="app-badge" style={{ background: tone.bg, color: tone.fg }}>
                            —
                          </span>
                        ) : (
                          <input
                            type="number"
                            min={0}
                            step={5}
                            value={value}
                            onChange={(e) => setMatrixValue(from.id, to.id, e.target.value)}
                            className="app-input !min-h-[30px] !w-[74px] !text-center !font-semibold"
                            style={{ background: tone.bg, color: tone.fg, borderColor: 'transparent' }}
                            aria-label={`Changeover ${from.name} to ${to.name} in minutes`}
                          />
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Badge tone="success">≤ 45 min · fast</Badge>
          <Badge tone="warning">46–70 min · medium</Badge>
          <Badge tone="error">&gt; 70 min · slow</Badge>
        </div>
      </Card>

      <Card>
        <SectionTitle icon={Plus} title="Product codes" subtitle="Assign every product code to a family and set its hourly output on the line." />
        <form onSubmit={submitProduct} className="mb-4 grid gap-3 rounded-[12px] border border-[#dedfe3] bg-[#fafafb] p-3 sm:grid-cols-[130px_1fr_180px_120px_auto]">
          <Field label="Code">
            <input className="app-input" placeholder="HYD-410" value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value })} />
          </Field>
          <Field label="Description">
            <input className="app-input" placeholder="Hydraulic pump 32 cc" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </Field>
          <Field label="Family">
            <select className="app-input" value={draft.familyId} onChange={(e) => setDraft({ ...draft, familyId: e.target.value })}>
              {families.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Output / hour">
            <input
              type="number"
              min={1}
              className="app-input"
              value={draft.outputPerHour}
              onChange={(e) => setDraft({ ...draft, outputPerHour: e.target.value })}
            />
          </Field>
          <div className="flex items-end">
            <button type="submit" className="app-btn app-btn-primary w-full">
              <Plus size={14} /> Add
            </button>
          </div>
        </form>

        <div className="app-scroll">
          <table className="app-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Description</th>
                <th>Family</th>
                <th>Output / hour</th>
                <th>Min / unit</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.code}>
                  <td className="font-bold">{p.code}</td>
                  <td>
                    <input className="app-input !min-h-[30px]" value={p.name} onChange={(e) => updateProduct(p.code, { name: e.target.value })} />
                  </td>
                  <td>
                    <select
                      className="app-input !min-h-[30px]"
                      value={p.familyId}
                      onChange={(e) => updateProduct(p.code, { familyId: e.target.value })}
                    >
                      {families.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input
                      type="number"
                      min={1}
                      className="app-input !min-h-[30px] !w-[90px]"
                      value={p.outputPerHour}
                      onChange={(e) => updateProduct(p.code, { outputPerHour: Math.max(1, Number(e.target.value) || 1) })}
                    />
                  </td>
                  <td className="text-[#60606c]">{(60 / p.outputPerHour).toFixed(1)}</td>
                  <td>
                    <button type="button" className="app-btn app-btn-sm" onClick={() => removeProduct(p.code)} title="Remove product">
                      <Trash2 size={12} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="!m-0 mt-2 text-[11px] text-[#60606c]">
          {products.length} product codes across {families.length} families
        </p>
      </Card>
    </div>
  )
}
