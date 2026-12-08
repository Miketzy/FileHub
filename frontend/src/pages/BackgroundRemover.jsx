import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, Eraser, Upload, Download, RotateCcw, Loader2, ZoomIn, ZoomOut, Trash2, ImagePlus, X, AlertCircle, Check } from 'lucide-react'
import CompareSlider from '../components/CompareSlider.jsx'
import { removeBg, composite, usingServer } from '../services/backgroundRemoval.js'

const MAX_MB = 15
const MAX_FILES = 20
const TYPES = ['image/jpeg', 'image/png', 'image/webp']
const DEFAULT_BG = { type: 'transparent' }
const SWATCHES = [
  { label: 'Transparent', bg: DEFAULT_BG },
  { label: 'White', bg: { type: 'color', color: '#ffffff' } },
  { label: 'Light blue', bg: { type: 'color', color: '#cfe8ff' } },
  { label: 'Light gray', bg: { type: 'color', color: '#e5e7eb' } },
]
const same = (a, b) => a.type === b.type && a.color === b.color
let nextId = 1

export default function BackgroundRemover() {
  const [items, setItems] = useState([])
  const [selId, setSelId] = useState(null)
  const [bg, setBg] = useState(DEFAULT_BG)
  const [format, setFormat] = useState('png')
  const [zoom, setZoom] = useState(1)
  const [notice, setNotice] = useState('')
  const [dragging, setDragging] = useState(false)
  const [previewUrl, setPreviewUrl] = useState(null)
  const [batchBusy, setBatchBusy] = useState(false)
  const fileRef = useRef(null)
  const bgFileRef = useRef(null)
  const urls = useRef(new Set())

  const sel = items.find((i) => i.id === selId) || items[0] || null
  const pending = items.filter((i) => i.status === 'queued' || i.status === 'error')
  const patch = (id, p) => setItems((l) => l.map((i) => (i.id === id ? { ...i, ...p } : i)))

  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), [])

  useEffect(() => {
    if (!sel?.cutout) { setPreviewUrl(null); return }
    let dead = false, u
    composite(sel.cutout, bg, 'png')
      .then((b) => { if (!dead) { u = URL.createObjectURL(b); setPreviewUrl(u) } })
      .catch(() => setNotice('Could not render the preview.'))
    return () => { dead = true; if (u) URL.revokeObjectURL(u) }
  }, [sel?.cutout, bg])

  const addFiles = (list) => {
    const errs = [], added = []
    for (const f of Array.from(list || [])) {
      if (items.length + added.length >= MAX_FILES) { errs.push(`Only ${MAX_FILES} images at a time.`); break }
      if (!TYPES.includes(f.type)) { errs.push(`${f.name}: use JPG, PNG or WebP.`); continue }
      if (f.size > MAX_MB * 1048576) { errs.push(`${f.name}: larger than ${MAX_MB} MB.`); continue }
      const srcUrl = URL.createObjectURL(f)
      urls.current.add(srcUrl)
      added.push({ id: nextId++, file: f, srcUrl, status: 'queued', stage: '', percent: null, cutout: null, error: '' })
    }
    setNotice(errs.join(' '))
    if (added.length) { setItems((l) => [...l, ...added]); setSelId((s) => s ?? added[0].id) }
    if (fileRef.current) fileRef.current.value = ''
  }

  const runOne = async (item) => {
    patch(item.id, { status: 'processing', stage: 'Starting', percent: null, error: '' })
    try {
      const cutout = await removeBg(item.file, ({ stage, percent }) => patch(item.id, { stage, percent }))
      patch(item.id, { status: 'done', cutout, percent: 100 })
    } catch (e) {
      patch(item.id, { status: 'error', error: e.message || 'Processing failed.' })
    }
  }
  const runAll = async () => {
    setBatchBusy(true)
    for (const it of pending) await runOne(it) // one at a time: the model is heavy
    setBatchBusy(false)
  }

  const save = async (item) => {
    try {
      const b = await composite(item.cutout, bg, format)
      const a = document.createElement('a')
      const u = URL.createObjectURL(b)
      a.href = u
      a.download = `${item.file.name.replace(/\.[^.]+$/, '')}-no-bg.${format}`
      a.click()
      setTimeout(() => URL.revokeObjectURL(u), 2000)
    } catch (e) { setNotice(e.message) }
  }
  const saveAll = async () => {
    for (const it of items.filter((i) => i.cutout)) { await save(it); await new Promise((r) => setTimeout(r, 300)) }
  }

  const pickBgImage = (f) => {
    if (bgFileRef.current) bgFileRef.current.value = ''
    if (!f) return
    if (!TYPES.includes(f.type)) return setNotice('Background must be a JPG, PNG or WebP image.')
    const u = URL.createObjectURL(f)
    urls.current.add(u)
    const img = new Image()
    img.onload = () => setBg({ type: 'image', image: img })
    img.src = u
  }

  const remove = (id) => {
    const it = items.find((i) => i.id === id)
    if (it) { URL.revokeObjectURL(it.srcUrl); urls.current.delete(it.srcUrl) }
    setItems((l) => l.filter((i) => i.id !== id))
    setSelId((s) => (s === id ? null : s))
  }
  const clearAll = () => { items.forEach((i) => URL.revokeObjectURL(i.srcUrl)); setItems([]); setSelId(null); setNotice('') }
  const resetEditing = () => { setBg(DEFAULT_BG); setFormat('png'); setZoom(1) }

  const btn = 'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50'
  const doneCount = items.filter((i) => i.cutout).length

  return (
    <section className="mx-auto max-w-6xl px-5 py-10 sm:py-14">
      <Link to="/" className="inline-flex items-center gap-1 text-sm font-medium text-ink/60 hover:text-ink">
        <ChevronLeft size={16} aria-hidden /> Back to dashboard
      </Link>
      <div className="mt-5 flex items-center gap-4">
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-signal-soft text-signal"><Eraser size={28} aria-hidden /></span>
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Background remover</h1>
          <p className="mt-1 text-sm text-ink/65">
            {usingServer ? 'Images are processed by the FileHub server and not stored.' : 'Images are processed on your device and never uploaded.'}
          </p>
        </div>
      </div>

      {notice && (
        <p role="alert" className="mt-5 flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden /> {notice}
        </p>
      )}

      <input ref={fileRef} type="file" multiple accept=".jpg,.jpeg,.png,.webp" className="sr-only" onChange={(e) => addFiles(e.target.files)} />
      <input ref={bgFileRef} type="file" accept=".jpg,.jpeg,.png,.webp" className="sr-only" onChange={(e) => pickBgImage(e.target.files?.[0])} />

      {!items.length ? (
        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files) }}
          className={`mt-8 grid place-items-center rounded-3xl border-2 border-dashed px-6 py-20 text-center transition-colors ${dragging ? 'border-signal bg-signal-soft/50' : 'border-line bg-mist'}`}
        >
          <Upload size={34} className="text-signal" aria-hidden />
          <p className="mt-3 text-lg font-semibold">Drop images here</p>
          <p className="mt-1 text-sm text-ink/60">JPG, PNG or WebP. Up to {MAX_MB} MB each, {MAX_FILES} at a time.</p>
          <button type="button" onClick={() => fileRef.current?.click()} className={`${btn} mt-6 bg-ink text-white`}>Choose images</button>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="min-w-0">
            <div className="rounded-3xl bg-mist p-3 sm:p-4">
              {sel.status === 'done' && previewUrl ? (
                <CompareSlider before={sel.srcUrl} after={previewUrl} zoom={zoom} />
              ) : (
                <div className="relative grid place-items-center overflow-hidden rounded-2xl">
                  <img src={sel.srcUrl} alt="Selected upload" className="max-h-[60vh] w-full object-contain" />
                  {sel.status === 'processing' && (
                    <div role="status" className="absolute inset-0 grid place-items-center bg-white/75">
                      <div className="w-56 text-center text-sm font-medium">
                        <Loader2 className="mx-auto mb-2 animate-spin text-signal" aria-hidden />
                        {sel.stage}{sel.percent != null ? ` ${sel.percent}%` : ''}
                        <div className="mt-2 h-1.5 overflow-hidden rounded bg-line">
                          <div className="h-full bg-signal transition-all" style={{ width: `${sel.percent ?? 15}%` }} />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
              {sel.status === 'error' && <p className="mt-3 text-sm font-medium text-red-700">{sel.error}</p>}
              {sel.status === 'done' && <p className="mt-3 text-center text-sm text-ink/60">Drag the slider to compare. Original on the left, result on the right.</p>}
            </div>

            <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {items.map((it) => (
                <li key={it.id} className={`rounded-2xl p-2 ring-1 ${it.id === sel.id ? 'ring-2 ring-signal' : 'ring-line'}`}>
                  <button type="button" onClick={() => setSelId(it.id)} className="block w-full text-left" aria-label={`Select ${it.file.name}`}>
                    <img src={it.srcUrl} alt="" className="aspect-[4/3] w-full rounded-xl bg-mist object-cover" />
                    <p className="mt-2 truncate text-xs font-medium">{it.file.name}</p>
                  </button>
                  <div className="mt-1 h-1 overflow-hidden rounded bg-line">
                    <div className="h-full bg-signal transition-all" style={{ width: it.status === 'done' ? '100%' : it.status === 'processing' ? `${it.percent ?? 15}%` : '0%' }} />
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-1 text-xs">
                    <span className="flex items-center gap-1 text-ink/65">
                      {it.status === 'done' && <Check size={13} className="text-signal" aria-hidden />}
                      {it.status === 'queued' ? 'Ready' : it.status === 'processing' ? 'Processing' : it.status === 'done' ? 'Done' : 'Failed'}
                    </span>
                    <span className="flex gap-1">
                      {(it.status === 'queued' || it.status === 'error') && (
                        <button type="button" disabled={batchBusy} onClick={() => runOne(it)} className="rounded-lg bg-ink px-2 py-1 font-semibold text-white disabled:opacity-50">
                          {it.status === 'error' ? 'Retry' : 'Process'}
                        </button>
                      )}
                      {it.cutout && (
                        <button type="button" onClick={() => save(it)} className="rounded-lg bg-signal px-2 py-1 font-semibold text-white" aria-label={`Download ${it.file.name}`}>
                          <Download size={13} aria-hidden />
                        </button>
                      )}
                      <button type="button" disabled={it.status === 'processing'} onClick={() => remove(it.id)} className="rounded-lg px-1.5 py-1 ring-1 ring-line disabled:opacity-50" aria-label={`Remove ${it.file.name}`}>
                        <X size={13} aria-hidden />
                      </button>
                    </span>
                  </div>
                </li>
              ))}
              <li>
                <button type="button" onClick={() => fileRef.current?.click()} className="grid h-full min-h-28 w-full place-items-center rounded-2xl border-2 border-dashed border-line text-sm font-medium text-ink/60 hover:border-signal hover:text-signal">
                  <span className="flex items-center gap-2"><Upload size={16} aria-hidden /> Add more</span>
                </button>
              </li>
            </ul>
          </div>

          <aside className="h-fit space-y-6 rounded-3xl p-5 ring-1 ring-line lg:sticky lg:top-24">
            <button type="button" onClick={runAll} disabled={batchBusy || !pending.length} className={`${btn} w-full bg-signal text-white`}>
              {batchBusy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Eraser size={16} aria-hidden />}
              {batchBusy ? 'Processing' : `Remove background (${pending.length})`}
            </button>

            <div>
              <p className="text-sm font-semibold">Background</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {SWATCHES.map((s) => (
                  <button key={s.label} type="button" onClick={() => setBg(s.bg)} aria-pressed={same(bg, s.bg)}
                    className={`rounded-lg px-3 py-1.5 text-sm font-medium ring-1 ${same(bg, s.bg) ? 'bg-ink text-white ring-ink' : 'ring-line hover:ring-ink/40'}`}>
                    {s.label}
                  </button>
                ))}
                <label className={`flex items-center gap-2 rounded-lg px-3 py-1 text-sm font-medium ring-1 ${bg.type === 'color' && !SWATCHES.some((s) => same(bg, s.bg)) ? 'ring-2 ring-ink' : 'ring-line'}`}>
                  Custom
                  <input type="color" value={bg.type === 'color' ? bg.color : '#ffffff'} onChange={(e) => setBg({ type: 'color', color: e.target.value })} className="h-6 w-8 cursor-pointer border-0 bg-transparent p-0" />
                </label>
                <button type="button" onClick={() => bgFileRef.current?.click()} aria-pressed={bg.type === 'image'}
                  className={`${btn} !px-3 !py-1.5 font-medium ring-1 ${bg.type === 'image' ? 'bg-ink text-white ring-ink' : 'ring-line'}`}>
                  <ImagePlus size={15} aria-hidden /> Image
                </button>
              </div>
            </div>

            <div>
              <p className="text-sm font-semibold">Zoom</p>
              <div className="mt-2 flex items-center gap-2">
                <button type="button" onClick={() => setZoom((z) => Math.max(1, z - 0.5))} disabled={zoom <= 1} className={`${btn} ring-1 ring-line`} aria-label="Zoom out"><ZoomOut size={16} /></button>
                <span className="w-14 text-center text-sm tabular-nums">{Math.round(zoom * 100)}%</span>
                <button type="button" onClick={() => setZoom((z) => Math.min(4, z + 0.5))} disabled={zoom >= 4} className={`${btn} ring-1 ring-line`} aria-label="Zoom in"><ZoomIn size={16} /></button>
              </div>
            </div>

            <div>
              <p className="text-sm font-semibold">Download as</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {[['png', 'PNG'], ['jpg', 'JPG']].map(([v, l]) => (
                  <button key={v} type="button" onClick={() => setFormat(v)} aria-pressed={format === v}
                    className={`rounded-lg py-2 text-sm font-medium ring-1 ${format === v ? 'bg-ink text-white ring-ink' : 'ring-line'}`}>{l}</button>
                ))}
              </div>
              <p className="mt-2 text-xs text-ink/60">
                {format === 'png' ? 'PNG keeps transparency.' : 'JPG has no transparency, so transparent areas become white unless you pick a background.'} Output keeps the original dimensions.
              </p>
            </div>

            <div className="space-y-2">
              <button type="button" disabled={!sel.cutout} onClick={() => save(sel)} className={`${btn} w-full bg-ink text-white`}><Download size={16} aria-hidden /> Download this image</button>
              <button type="button" disabled={doneCount < 2} onClick={saveAll} className={`${btn} w-full ring-1 ring-line`}><Download size={16} aria-hidden /> Download all ({doneCount})</button>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={resetEditing} className={`${btn} ring-1 ring-line`}><RotateCcw size={15} aria-hidden /> Reset</button>
                <button type="button" onClick={clearAll} disabled={batchBusy} className={`${btn} ring-1 ring-line`}><Trash2 size={15} aria-hidden /> Clear all</button>
              </div>
            </div>
          </aside>
        </div>
      )}
    </section>
  )
}
