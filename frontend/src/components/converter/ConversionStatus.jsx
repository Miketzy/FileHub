import { CheckCircle2, AlertCircle, Loader2, Download, RotateCcw, Check } from 'lucide-react'
import { formatSize } from '../../lib/converter/rules.js'

const STEPS = [['uploading', 'Upload'], ['converting', 'Convert'], ['downloading', 'Receive']]

// Only the upload and receive steps show a percentage, because only the browser can measure those.
// The conversion itself is shown as "in progress" with a real elapsed time, never a made-up percentage.
export default function ConversionStatus({ status, phase, percent, elapsed, error, result, onCancel, onAnother, onRetry }) {
  if (status === 'converting') {
    const at = STEPS.findIndex(([k]) => k === phase)
    return (
      <div className="rounded-2xl p-5 ring-1 ring-line" role="status" aria-live="polite">
        <p className="flex items-center gap-2 font-semibold"><Loader2 size={18} className="animate-spin text-signal" aria-hidden /> Processing</p>
        <ol className="mt-4 grid grid-cols-3 gap-2 text-xs font-medium sm:text-sm">
          {STEPS.map(([k, label], i) => (
            <li key={k} className={i < at ? 'text-emerald-700' : i === at ? 'text-ink' : 'text-ink/40'}>
              <span className="flex items-center gap-1">{i < at && <Check size={13} aria-hidden />}{label}</span>
              <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-mist">
                <span className={`block h-full ${i < at ? 'w-full bg-emerald-500' : i === at ? (k === 'converting' ? 'w-full animate-pulse bg-signal' : 'bg-signal transition-[width]') : 'w-0'}`}
                  style={i === at && k !== 'converting' ? { width: `${Math.round(percent * 100)}%` } : undefined} />
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-sm text-ink/65">
          {phase === 'uploading' && `Uploading ${Math.round(percent * 100)}%`}
          {phase === 'converting' && `Converting on the server. ${elapsed}s so far.`}
          {phase === 'downloading' && `Receiving the converted file${percent ? ` ${Math.round(percent * 100)}%` : ''}`}
        </p>
        <button type="button" onClick={onCancel} className="mt-4 rounded-lg px-3 py-1.5 text-sm font-medium ring-1 ring-line hover:bg-mist">Cancel</button>
      </div>
    )
  }
  if (status === 'done' && result) {
    return (
      <div className="rounded-2xl bg-emerald-50 p-5" role="status">
        <p className="flex items-center gap-2 font-semibold text-emerald-800"><CheckCircle2 size={18} aria-hidden /> Completed</p>
        <p className="mt-1 text-sm text-emerald-900">{result.name} · {formatSize(result.size)}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <a href={result.url} download={result.name} className="inline-flex items-center gap-2 rounded-xl bg-signal px-5 py-2.5 text-sm font-semibold text-white"><Download size={16} aria-hidden /> Download {result.name.split('.').pop().toUpperCase()}</a>
          <button type="button" onClick={onAnother} className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold ring-1 ring-line"><RotateCcw size={16} aria-hidden /> Convert another file</button>
        </div>
      </div>
    )
  }
  if (status === 'failed' && error) {
    return (
      <div className="rounded-2xl bg-red-50 p-5" role="alert">
        <p className="flex items-center gap-2 font-semibold text-red-800"><AlertCircle size={18} aria-hidden /> Failed</p>
        <p className="mt-1 text-sm text-red-900">{error.message}</p>
        {error.code !== 'aborted' && onRetry && ['network', 'timeout', 'busy', 'conversion_failed', 'unavailable'].includes(error.code) && (
          <button type="button" onClick={onRetry} className="mt-4 rounded-xl bg-white px-4 py-2 text-sm font-semibold ring-1 ring-red-200">Try again</button>
        )}
      </div>
    )
  }
  return null
}
