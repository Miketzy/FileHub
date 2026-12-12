import { ArrowUp, ArrowDown, BadgeCheck, X } from 'lucide-react'
import { formatBytes, formatSpeed, formatEta } from '../../lib/transfer/format.js'

const LABEL = { waiting: 'Waiting', sending: 'Sending', receiving: 'Receiving', done: 'Complete', failed: 'Failed', declined: 'Declined', cancelled: 'Cancelled' }

function Row({ t }) {
  const pct = t.size ? Math.min(100, Math.round((t.bytes / t.size) * 100)) : t.status === 'done' ? 100 : 0
  const active = t.status === 'sending' || t.status === 'receiving'
  const Dir = t.dir === 'send' ? ArrowUp : ArrowDown
  return (
    <li className="rounded-2xl p-4 ring-1 ring-line">
      <div className="flex items-center gap-3">
        <Dir size={18} className="shrink-0 text-signal" aria-hidden />
        <span className="min-w-0 flex-1 truncate font-medium">{t.name}</span>
        <span className={`shrink-0 text-sm font-medium ${t.status === 'failed' || t.status === 'cancelled' || t.status === 'declined' ? 'text-red-700' : t.status === 'done' ? 'text-emerald-700' : 'text-ink/60'}`}>{LABEL[t.status]}</span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-mist" role="progressbar" aria-label={`${t.name} progress`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className={`h-full transition-[width] duration-200 ${t.status === 'failed' ? 'bg-red-500' : 'bg-signal'}`} style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-2 flex flex-wrap justify-between gap-x-4 text-xs text-ink/65">
        <span>{formatBytes(t.bytes)} of {formatBytes(t.size)} ({pct}%)</span>
        {active && <span>{formatSpeed(t.speed)} · {formatEta(t.eta)} left</span>}
        {t.status === 'done' && t.verified && <span className="inline-flex items-center gap-1 text-emerald-700"><BadgeCheck size={14} aria-hidden /> SHA-256 verified</span>}
      </div>
      {t.error && <p className="mt-2 text-xs font-medium text-red-700">{t.error}</p>}
    </li>
  )
}

export default function TransferList({ rows, onCancel }) {
  if (!rows.length) return null
  const live = rows.some((r) => ['sending', 'receiving', 'waiting'].includes(r.status))
  return (
    <div className="mt-6">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-display text-lg font-bold">Transfers</h2>
        {live && <button type="button" onClick={onCancel} className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm font-medium text-red-700 ring-1 ring-red-200 hover:bg-red-50"><X size={14} aria-hidden /> Cancel transfer</button>}
      </div>
      <ul className="space-y-3">{rows.map((t) => <Row key={t.id} t={t} />)}</ul>
    </div>
  )
}
