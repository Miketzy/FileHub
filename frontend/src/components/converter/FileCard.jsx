import { useRef } from 'react'
import { FileText, RefreshCw, X } from 'lucide-react'
import { extOf, formatSize } from '../../lib/converter/rules.js'

export default function FileCard({ file, accept, locked, onRemove, onReplace }) {
  const input = useRef(null)
  return (
    <div className="flex items-center gap-4 rounded-2xl p-4 ring-1 ring-line">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-signal-soft text-signal"><FileText size={22} aria-hidden /></span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold" title={file.name}>{file.name}</p>
        <p className="mt-0.5 flex items-center gap-2 text-sm text-ink/60">
          <span className="rounded-md bg-mist px-1.5 py-0.5 text-xs font-semibold text-ink">{extOf(file.name).slice(1).toUpperCase()}</span>
          {formatSize(file.size)}
        </p>
      </div>
      <button type="button" disabled={locked} onClick={() => input.current?.click()} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium ring-1 ring-line hover:bg-mist disabled:opacity-50">
        <RefreshCw size={14} aria-hidden /> <span className="hidden sm:inline">Replace</span><span className="sr-only sm:hidden">Replace file</span>
      </button>
      <button type="button" disabled={locked} onClick={onRemove} aria-label={`Remove ${file.name}`} className="rounded-lg p-2 ring-1 ring-line hover:bg-mist disabled:opacity-50"><X size={16} /></button>
      <input ref={input} type="file" accept={accept.join(',')} className="sr-only" onChange={(e) => { if (e.target.files?.[0]) onReplace(e.target.files[0]); e.target.value = '' }} />
    </div>
  )
}
