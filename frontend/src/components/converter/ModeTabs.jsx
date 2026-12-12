import { FileText, ArrowRight } from 'lucide-react'
import { MODES } from '../../lib/converter/rules.js'

export default function ModeTabs({ mode, onChange, disabled }) {
  return (
    <div role="tablist" aria-label="Conversion type" className="grid grid-cols-2 gap-2 rounded-2xl bg-mist p-1.5">
      {Object.values(MODES).map((m) => {
        const [from, to] = m.label.split(' to ')
        const on = m.id === mode
        return (
          <button key={m.id} type="button" role="tab" aria-selected={on} disabled={disabled} onClick={() => onChange(m.id)}
            className={`flex items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-semibold transition-colors disabled:opacity-60 ${on ? 'bg-white shadow ring-1 ring-line' : 'text-ink/60 hover:text-ink'}`}>
            <FileText size={16} aria-hidden /> {from} <ArrowRight size={14} aria-hidden /> {to}
          </button>
        )
      })}
    </div>
  )
}
