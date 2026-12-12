import { useRef, useState } from 'react'
import { Upload, X, File as FileIcon, Send } from 'lucide-react'
import { formatBytes } from '../../lib/transfer/format.js'

export default function FileQueue({ queue, onAdd, onRemove, onSend, disabled }) {
  const input = useRef(null)
  const [drag, setDrag] = useState(false)
  const total = queue.reduce((s, i) => s + i.file.size, 0)
  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); onAdd(e.dataTransfer.files) }}
        className={`grid place-items-center rounded-3xl border-2 border-dashed px-6 py-12 text-center ${drag ? 'border-signal bg-signal-soft/50' : 'border-line bg-mist'}`}>
        <Upload size={30} className="text-signal" aria-hidden />
        <p className="mt-3 font-semibold">Drop files here</p>
        <p className="mt-1 text-sm text-ink/60">Any type and size. Videos are streamed, not loaded into memory.</p>
        <button type="button" onClick={() => input.current?.click()} className="mt-5 rounded-xl bg-ink px-5 py-2.5 text-sm font-semibold text-white">Choose files</button>
        <input ref={input} type="file" multiple className="sr-only" onChange={(e) => { onAdd(e.target.files); e.target.value = '' }} />
      </div>
      {queue.length > 0 && (
        <div className="mt-4">
          <ul className="divide-y divide-line rounded-2xl ring-1 ring-line">
            {queue.map((i) => (
              <li key={i.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                <FileIcon size={18} className="shrink-0 text-ink/50" aria-hidden />
                <span className="min-w-0 flex-1 truncate font-medium">{i.file.name}</span>
                <span className="shrink-0 text-ink/60">{formatBytes(i.file.size)}</span>
                <button type="button" onClick={() => onRemove(i.id)} aria-label={`Remove ${i.file.name}`} className="rounded-lg p-1 hover:bg-mist"><X size={16} /></button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={onSend} disabled={disabled} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-signal px-5 py-3 text-sm font-semibold text-white disabled:opacity-50 sm:w-auto">
            <Send size={16} aria-hidden /> Send {queue.length} file{queue.length === 1 ? '' : 's'} ({formatBytes(total)})
          </button>
        </div>
      )}
    </div>
  )
}
