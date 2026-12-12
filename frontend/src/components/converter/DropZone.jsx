import { useRef, useState } from 'react'
import { Upload } from 'lucide-react'
import { MAX_MB } from '../../lib/converter/rules.js'

export default function DropZone({ accept, label, disabled, onFile }) {
  const input = useRef(null)
  const [drag, setDrag] = useState(false)
  const take = (list) => { if (list?.length) onFile(list[0], list.length > 1) }
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); if (!disabled) setDrag(true) }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); if (!disabled) take(e.dataTransfer.files) }}
      className={`grid place-items-center rounded-3xl border-2 border-dashed px-6 py-14 text-center transition-colors sm:py-20 ${drag ? 'border-signal bg-signal-soft/50' : 'border-line bg-mist'}`}>
      <span className="grid h-14 w-14 place-items-center rounded-2xl bg-signal-soft text-signal"><Upload size={26} aria-hidden /></span>
      <p className="mt-4 text-lg font-semibold">Drop your {label} file here</p>
      <p className="mt-1 text-sm text-ink/60">{accept.map((e) => e.slice(1).toUpperCase()).join(' or ')}, up to {MAX_MB} MB</p>
      <button type="button" disabled={disabled} onClick={() => input.current?.click()} className="mt-6 rounded-xl bg-ink px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Browse files</button>
      <input ref={input} type="file" accept={accept.join(',')} className="sr-only" onChange={(e) => { take(e.target.files); e.target.value = '' }} />
    </div>
  )
}
