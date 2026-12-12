import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, FileText, Info, AlertCircle, RefreshCw } from 'lucide-react'
import ModeTabs from '../components/converter/ModeTabs.jsx'
import DropZone from '../components/converter/DropZone.jsx'
import FileCard from '../components/converter/FileCard.jsx'
import ConversionStatus from '../components/converter/ConversionStatus.jsx'
import { MODES, ConverterError, validateFile, baseOf } from '../lib/converter/rules.js'
import { convertFile, getCapabilities } from '../services/converterApi.js'

export default function Converter() {
  const [modeId, setModeId] = useState('word-to-pdf')
  const [file, setFile] = useState(null)
  const [status, setStatus] = useState('idle') // idle | ready | converting | done | failed
  const [phase, setPhase] = useState('uploading')
  const [percent, setPercent] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)
  const [caps, setCaps] = useState(null)
  const inFlight = useRef(false) // blocks duplicate requests
  const abort = useRef(null)
  const started = useRef(0)
  const mode = MODES[modeId]

  const checkServer = useCallback(() => { setCaps(null); getCapabilities().then(setCaps) }, [])
  useEffect(() => { checkServer() }, [checkServer])

  useEffect(() => {
    if (status !== 'converting') return
    const id = setInterval(() => setElapsed(Math.floor((performance.now() - started.current) / 1000)), 500)
    return () => clearInterval(id)
  }, [status])

  useEffect(() => () => { abort.current?.abort() }, [])
  useEffect(() => () => { if (result?.url) URL.revokeObjectURL(result.url) }, [result])

  const reset = useCallback(() => {
    abort.current?.abort()
    inFlight.current = false
    setFile(null); setResult(null); setError(null); setStatus('idle'); setPercent(0); setElapsed(0)
  }, [])

  const pick = useCallback(async (f, many = false) => {
    if (inFlight.current) return
    setResult(null)
    try {
      await validateFile(f, modeId)
      setFile(f); setError(many ? new ConverterError('info', 'Only one file can be converted at a time. Using the first one.') : null); setStatus('ready')
    } catch (e) {
      setFile(null); setError(e); setStatus(e.code ? 'failed' : 'idle')
    }
  }, [modeId])

  const changeMode = (id) => { if (!inFlight.current) { reset(); setModeId(id) } }

  const convert = async () => {
    if (inFlight.current || !file) return
    inFlight.current = true
    const ac = new AbortController()
    abort.current = ac
    started.current = performance.now()
    setError(null); setResult(null); setPercent(0); setElapsed(0); setPhase('uploading'); setStatus('converting')
    try {
      const blob = await convertFile({
        file, target: mode.target, signal: ac.signal,
        onPhase: (p) => { setPhase(p); setPercent(0) },
        onProgress: (p, v) => setPercent(v),
      })
      setResult({ blob, url: URL.createObjectURL(blob), name: `${baseOf(file.name)}.${mode.target}`, size: blob.size })
      setStatus('done')
    } catch (e) {
      if (e.code === 'aborted') setStatus(file ? 'ready' : 'idle')
      else { setError(e instanceof ConverterError ? e : new ConverterError('conversion_failed', 'Something went wrong.')); setStatus('failed') }
    } finally {
      inFlight.current = false
    }
  }

  const supported = caps?.reachable && (mode.id === 'word-to-pdf' ? caps.wordToPdf : caps.pdfToWord)
  const busy = status === 'converting'
  const canConvert = Boolean(file) && supported && (status === 'ready' || (status === 'failed' && file))

  return (
    <section className="mx-auto max-w-3xl px-5 py-10 sm:py-14">
      <Link to="/" className="inline-flex items-center gap-1 text-sm font-medium text-ink/60 hover:text-ink"><ChevronLeft size={16} aria-hidden /> Back to dashboard</Link>
      <div className="mt-5 flex items-center gap-4">
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-signal-soft text-signal"><FileText size={28} aria-hidden /></span>
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">File converter</h1>
          <p className="mt-1 text-sm text-ink/65">Word to PDF and PDF to editable Word.</p>
        </div>
      </div>

      {caps && !supported && (
        <div role="alert" className="mt-6 flex items-start gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <Info size={18} className="mt-0.5 shrink-0" aria-hidden />
          <div className="flex-1">
            {!caps.configured && <>The conversion server is not set up yet. Set <code>VITE_API_URL</code> in <code>frontend/.env</code> and restart. See CONVERTER_SETUP.md.</>}
            {caps.configured && !caps.reachable && <>Cannot reach the conversion server. Check that the Laravel backend is running and CORS allows this site.</>}
            {caps.reachable && <>{mode.label} is not available on the server: {mode.id === 'word-to-pdf' ? 'LibreOffice is not installed.' : 'the pdf2docx Python package is not installed.'}</>}
          </div>
          <button type="button" onClick={checkServer} className="inline-flex items-center gap-1 font-semibold underline"><RefreshCw size={13} aria-hidden /> Check again</button>
        </div>
      )}

      <div className="mt-8 space-y-5">
        <ModeTabs mode={modeId} onChange={changeMode} disabled={busy} />

        {!file && <DropZone accept={mode.accept} label={mode.id === 'word-to-pdf' ? 'Word' : 'PDF'} disabled={busy} onFile={pick} />}
        {!file && status === 'idle' && <p className="text-center text-sm text-ink/55">No file selected yet.</p>}

        {file && <FileCard file={file} accept={mode.accept} locked={busy} onRemove={reset} onReplace={pick} />}

        {error && status !== 'failed' && <p role="status" className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{error.message}</p>}

        {file && status !== 'done' && !busy && (
          <button type="button" onClick={convert} disabled={!canConvert}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-signal px-5 py-3 text-sm font-semibold text-white disabled:opacity-50 sm:w-auto">
            Convert to {mode.outLabel}
          </button>
        )}

        {!file && status === 'failed' && error && (
          <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800"><AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden /> {error.message}</p>
        )}
        {file && (
          <ConversionStatus status={status} phase={phase} percent={percent} elapsed={elapsed} error={error} result={result}
            onCancel={() => abort.current?.abort()} onAnother={reset} onRetry={convert} />
        )}
      </div>
    </section>
  )
}
