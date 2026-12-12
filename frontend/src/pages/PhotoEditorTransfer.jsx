import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, UserSquare2, Upload, Shirt, Sparkles, Loader2, Download, Printer, AlertCircle, Info } from 'lucide-react'
import CompareSlider from '../components/CompareSlider.jsx'
import { CLOTHING } from '../data/clothing.js'
import { removeBg } from '../services/backgroundRemoval.js'
import { detectFace, prepareInput, requestClothing, restoreFace, cropFor, renderPhoto, buildSheet, toBlob, toInches, PRESETS, SHEETS, hasBackend } from '../services/photoTools.js'

const MAX_MB = 10
const TYPES = ['image/jpeg', 'image/png', 'image/webp']
const BGS = [['White', '#ffffff'], ['Light blue', '#cfe8ff'], ['Light gray', '#e5e7eb']]
const card = 'rounded-3xl p-5 ring-1 ring-line'
const input = 'w-full rounded-lg px-3 py-2 text-sm ring-1 ring-line'

function download(blob, name) {
  const a = document.createElement('a')
  const u = URL.createObjectURL(blob)
  a.href = u; a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(u), 2000)
}

export default function PhotoEditor() {
  const [file, setFile] = useState(null)
  const [img, setImg] = useState(null)
  const [face, setFace] = useState(null)
  const [faceMsg, setFaceMsg] = useState('')
  const [clothing, setClothing] = useState('')
  const [status, setStatus] = useState('idle') // idle | working | ready
  const [stage, setStage] = useState('')
  const [error, setError] = useState('')
  const [res, setRes] = useState(null) // { prep, bmp }
  const [bgKey, setBgKey] = useState('#ffffff')
  const [custom, setCustom] = useState('#f4d9c6')
  const [size, setSize] = useState('2x2')
  const [cw, setCw] = useState(2), [ch, setCh] = useState(2), [unit, setUnit] = useState('in')
  const [dpi, setDpi] = useState(300)
  const [fit, setFit] = useState(1)
  const [brightness, setBrightness] = useState(100)
  const [contrast, setContrast] = useState(100)
  const [format, setFormat] = useState('jpg')
  const [sheet, setSheet] = useState('4r')
  const [urls, setUrls] = useState({ before: null, after: null })
  const [dragging, setDragging] = useState(false)
  const fileRef = useRef(null)
  const srcUrl = useRef(null)

  const bg = bgKey === 'custom' ? custom : bgKey
  const dims = size === 'custom' ? { w: toInches(cw, unit), h: toInches(ch, unit) } : PRESETS[size]
  const validDims = dims.w > 0 && dims.h > 0 && dims.w <= 12 && dims.h <= 12
  const ready = status === 'ready' && res

  useEffect(() => () => srcUrl.current && URL.revokeObjectURL(srcUrl.current), [])

  const onFile = async (f) => {
    if (fileRef.current) fileRef.current.value = ''
    if (!f) return
    if (!TYPES.includes(f.type)) return setError('Use a JPG, PNG or WebP photo.')
    if (f.size > MAX_MB * 1048576) return setError(`The photo is larger than ${MAX_MB} MB.`)
    setError(''); setFace(null); setFaceMsg('Looking for your face'); setRes(null); setStatus('idle')
    if (srcUrl.current) URL.revokeObjectURL(srcUrl.current)
    srcUrl.current = URL.createObjectURL(f)
    const im = new Image()
    im.onload = async () => {
      if (Math.min(im.naturalWidth, im.naturalHeight) < 400) { setFaceMsg(''); return setError('The photo is too small. Use one at least 400 px wide.') }
      setFile(f); setImg(im)
      try {
        const fc = await detectFace(im)
        setFace(fc)
        setFaceMsg(fc.multiple ? 'Several faces found. The largest one will be used.' : 'Face found')
      } catch (e) { setFaceMsg(''); setError(e.message) }
    }
    im.onerror = () => { setFaceMsg(''); setError('This image could not be read.') }
    im.src = srcUrl.current
  }

  const generate = async () => {
    setStatus('working'); setError(''); setRes(null)
    try {
      setStage('Preparing your photo')
      const prep = await prepareInput(img, face)
      setStage('Changing clothing with AI. This can take up to a minute.')
      const ai = await requestClothing(prep, clothing)
      setStage('Keeping your original face and hair')
      const merged = await restoreFace(prep, ai)
      setStage('Removing background')
      const cut = await removeBg(new File([merged], 'photo.png', { type: 'image/png' }), ({ percent }) => percent != null && setStage(`Removing background ${percent}%`))
      setRes({ prep, bmp: await createImageBitmap(cut) })
      setStatus('ready')
    } catch (e) {
      setError(e.message || 'Something went wrong.'); setStatus('idle')
    }
  }

  // Live preview: only canvas work, no new AI call.
  useEffect(() => {
    if (!ready || !validDims) return
    let dead = false
    const k = Math.min(1, 700 / Math.max(dims.w, dims.h) / dpi) // preview scale
    const w = Math.max(1, Math.round(dims.w * dpi * k)), h = Math.max(1, Math.round(dims.h * dpi * k))
    const crop = cropFor(res.prep.face, dims.w / dims.h, fit)
    const after = renderPhoto(res.bmp, crop, { width: w, height: h, bg, brightness, contrast })
    const before = renderPhoto(res.prep.canvas, crop, { width: w, height: h, bg: '#d9d9d9', filter: false })
    Promise.all([toBlob(after, 'image/jpeg', 0.9), toBlob(before, 'image/jpeg', 0.9)]).then(([a, b]) => {
      if (dead) return
      setUrls((o) => { o.after && URL.revokeObjectURL(o.after); o.before && URL.revokeObjectURL(o.before); return { after: URL.createObjectURL(a), before: URL.createObjectURL(b) } })
    })
    return () => { dead = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [res, status, bg, size, cw, ch, unit, dpi, fit, brightness, contrast])

  const finalCanvas = () => {
    const w = Math.round(dims.w * dpi), h = Math.round(dims.h * dpi)
    if (Math.max(w, h) > 7000) throw new Error('That size at this resolution is too large. Lower the size or resolution.')
    return renderPhoto(res.bmp, cropFor(res.prep.face, dims.w / dims.h, fit), { width: w, height: h, bg, brightness, contrast })
  }
  const mime = format === 'jpg' ? 'image/jpeg' : 'image/png'
  const safe = (fn) => async () => { try { await fn() } catch (e) { setError(e.message) } }
  const saveSingle = safe(async () => download(await toBlob(finalCanvas(), mime, 0.95), `id-photo.${format}`))
  const savePrint = safe(async () => {
    const { canvas, count } = buildSheet(finalCanvas(), dims.w, dims.h, sheet, dpi)
    download(await toBlob(canvas, mime, 0.95), `id-photo-sheet-${count}x.${format}`)
  })

  const groups = ['Male', 'Female']
  const canGenerate = hasBackend && face && clothing && status !== 'working'

  return (
    <section className="mx-auto max-w-6xl px-5 py-10 sm:py-14">
      <Link to="/" className="inline-flex items-center gap-1 text-sm font-medium text-ink/60 hover:text-ink"><ChevronLeft size={16} aria-hidden /> Back to dashboard</Link>
      <div className="mt-5 flex items-center gap-4">
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-signal-soft text-signal"><UserSquare2 size={28} aria-hidden /></span>
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">2×2 photo editor</h1>
          <p className="mt-1 text-sm text-ink/65">AI formal clothing, your own face, ID photo sizes and a print-ready sheet.</p>
        </div>
      </div>

      {!hasBackend && (
        <p className="mt-5 flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <Info size={18} className="mt-0.5 shrink-0" aria-hidden /> The AI clothing step runs on the Laravel backend. Set <code>VITE_API_URL</code> in <code>frontend/.env</code> and restart. See PHOTO_EDITOR_SETUP.md.
        </p>
      )}
      {error && <p role="alert" className="mt-5 flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700"><AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden /> {error}</p>}
      <input ref={fileRef} type="file" accept=".jpg,.jpeg,.png,.webp" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="min-w-0">
          {!img ? (
            <div
              onDragOver={(e) => { e.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); onFile(e.dataTransfer.files?.[0]) }}
              className={`grid place-items-center rounded-3xl border-2 border-dashed px-6 py-24 text-center ${dragging ? 'border-signal bg-signal-soft/50' : 'border-line bg-mist'}`}>
              <Upload size={34} className="text-signal" aria-hidden />
              <p className="mt-3 text-lg font-semibold">Drop your photo here</p>
              <p className="mt-1 text-sm text-ink/60">A clear, front-facing photo. JPG, PNG or WebP, up to {MAX_MB} MB.</p>
              <button type="button" onClick={() => fileRef.current?.click()} className="mt-6 rounded-xl bg-ink px-5 py-2.5 text-sm font-semibold text-white">Choose photo</button>
              {faceMsg && <p role="status" className="mt-4 text-sm text-ink/60">{faceMsg}</p>}
            </div>
          ) : (
            <div className="rounded-3xl bg-mist p-3 sm:p-4">
              {ready && urls.after && urls.before ? (
                <div className="mx-auto max-w-md">
                  <CompareSlider before={urls.before} after={urls.after} zoom={1} />
                  <p className="mt-3 text-center text-sm text-ink/60">Drag the slider. Original on the left, result on the right.</p>
                </div>
              ) : (
                <div className="relative grid place-items-center overflow-hidden rounded-2xl">
                  <img src={srcUrl.current} alt="Your uploaded photo" className="max-h-[65vh] w-full object-contain" />
                  {status === 'working' && (
                    <div role="status" className="absolute inset-0 grid place-items-center bg-white/80 p-6 text-center text-sm font-medium">
                      <div><Loader2 className="mx-auto mb-2 animate-spin text-signal" aria-hidden />{stage}</div>
                    </div>
                  )}
                </div>
              )}
              <div className="mt-3 flex items-center justify-between gap-3 text-sm">
                <span className="text-ink/65" role="status">{faceMsg}</span>
                <button type="button" disabled={status === 'working'} onClick={() => fileRef.current?.click()} className="rounded-lg px-3 py-1.5 font-medium ring-1 ring-line disabled:opacity-50">Change photo</button>
              </div>
            </div>
          )}
        </div>

        <aside className="space-y-5">
          <div className={card}>
            <h2 className="font-display text-lg font-bold">Clothing</h2>
            {groups.map((g) => (
              <fieldset key={g} className="mt-3">
                <legend className="text-sm font-medium text-ink/60">{g}</legend>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {CLOTHING.filter((c) => c.group === g).map((c) => (
                    <button key={c.id} type="button" onClick={() => setClothing(c.id)} aria-pressed={clothing === c.id} disabled={status === 'working'}
                      className={`flex items-center gap-2 rounded-xl px-3 py-3 text-left text-sm font-medium ring-1 ${clothing === c.id ? 'bg-ink text-white ring-ink' : 'ring-line hover:ring-ink/40'}`}>
                      <Shirt size={18} className="shrink-0" aria-hidden /> {c.label}
                    </button>
                  ))}
                </div>
              </fieldset>
            ))}
            <button type="button" onClick={generate} disabled={!canGenerate} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-signal px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">
              {status === 'working' ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Sparkles size={16} aria-hidden />}
              {status === 'working' ? 'Generating' : ready ? 'Generate again' : 'Generate photo'}
            </button>
            {!clothing && img && <p className="mt-2 text-xs text-ink/60">Choose a clothing style first.</p>}
            <p className="mt-3 text-xs text-ink/55">Your photo is sent to an AI provider to change the clothing, and is not stored by FileHub. The original head is pasted back so your face stays the same.</p>
          </div>

          <fieldset disabled={!ready} className={`${card} space-y-5 disabled:opacity-50`}>
            <legend className="sr-only">Photo settings</legend>
            <div>
              <h2 className="font-display text-lg font-bold">Background</h2>
              <div className="mt-2 flex flex-wrap gap-2">
                {BGS.map(([l, v]) => (
                  <button key={v} type="button" aria-pressed={bgKey === v} onClick={() => setBgKey(v)} className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium ring-1 ${bgKey === v ? 'ring-2 ring-ink' : 'ring-line'}`}>
                    <span className="h-4 w-4 rounded-full ring-1 ring-black/15" style={{ background: v }} /> {l}
                  </button>
                ))}
                <label className={`flex items-center gap-2 rounded-lg px-3 py-1 text-sm font-medium ring-1 ${bgKey === 'custom' ? 'ring-2 ring-ink' : 'ring-line'}`}>
                  Custom <input type="color" value={custom} onChange={(e) => { setCustom(e.target.value); setBgKey('custom') }} className="h-6 w-8 border-0 bg-transparent p-0" />
                </label>
              </div>
            </div>
            <div>
              <h2 className="font-display text-lg font-bold">Photo size</h2>
              <select aria-label="Photo size" value={size} onChange={(e) => setSize(e.target.value)} className={`${input} mt-2`}>
                {Object.entries(PRESETS).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}
                <option value="custom">Custom</option>
              </select>
              {size === 'custom' && (
                <div className="mt-2 grid grid-cols-3 gap-2">
                  <input aria-label="Width" type="number" min="0.5" step="0.1" value={cw} onChange={(e) => setCw(+e.target.value)} className={input} />
                  <input aria-label="Height" type="number" min="0.5" step="0.1" value={ch} onChange={(e) => setCh(+e.target.value)} className={input} />
                  <select aria-label="Unit" value={unit} onChange={(e) => setUnit(e.target.value)} className={input}><option value="in">in</option><option value="mm">mm</option><option value="cm">cm</option></select>
                </div>
              )}
              {!validDims && <p className="mt-2 text-xs text-red-700">Enter a width and height between 0 and 12 inches.</p>}
              <select aria-label="Resolution" value={dpi} onChange={(e) => setDpi(+e.target.value)} className={`${input} mt-2`}>
                <option value={300}>300 dpi (standard print)</option><option value={600}>600 dpi (high resolution)</option>
              </select>
            </div>
            <div className="space-y-3">
              <h2 className="font-display text-lg font-bold">Adjust</h2>
              {[['Face size', fit, setFit, 0.8, 1.3, 0.02, `${Math.round((1 / fit) * 100)}%`], ['Brightness', brightness, setBrightness, 70, 130, 1, `${brightness}%`], ['Contrast', contrast, setContrast, 70, 130, 1, `${contrast}%`]].map(([l, v, set, mn, mx, st, shown]) => (
                <label key={l} className="block text-sm">
                  <span className="flex justify-between"><span>{l}</span><span className="tabular-nums text-ink/60">{shown}</span></span>
                  <input type="range" min={mn} max={mx} step={st} value={v} onChange={(e) => set(+e.target.value)} className="w-full" />
                </label>
              ))}
              <button type="button" onClick={() => { setFit(1); setBrightness(100); setContrast(100) }} className="text-sm font-medium text-signal">Reset adjustments</button>
            </div>
          </fieldset>

          <fieldset disabled={!ready || !validDims} className={`${card} space-y-3 disabled:opacity-50`}>
            <legend className="sr-only">Export</legend>
            <h2 className="font-display text-lg font-bold">Export</h2>
            <div className="grid grid-cols-2 gap-2">
              {[['jpg', 'JPG'], ['png', 'PNG']].map(([v, l]) => (
                <button key={v} type="button" onClick={() => setFormat(v)} aria-pressed={format === v} className={`rounded-lg py-2 text-sm font-medium ring-1 ${format === v ? 'bg-ink text-white ring-ink' : 'ring-line'}`}>{l}</button>
              ))}
            </div>
            <button type="button" onClick={saveSingle} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-sm font-semibold text-white"><Download size={16} aria-hidden /> Download photo</button>
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <button type="button" onClick={savePrint} className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold ring-1 ring-line"><Printer size={16} aria-hidden /> Print sheet</button>
              <select aria-label="Paper size" value={sheet} onChange={(e) => setSheet(e.target.value)} className={input}>
                {Object.entries(SHEETS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
              </select>
            </div>
            <p className="text-xs text-ink/55">The sheet repeats the photo as many times as fit, with thin cut guides. Print at 100% scale. The AI image is 1024 px, so very large sizes are enlarged.</p>
          </fieldset>
        </aside>
      </div>
    </section>
  )
}
