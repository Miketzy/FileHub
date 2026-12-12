import { Wifi, Globe, Server, ShieldCheck, Smartphone, X } from 'lucide-react'

const PHASES = {
  signaling: ['Contacting server', 'bg-amber-100 text-amber-900'],
  waiting: ['Waiting for the other device', 'bg-amber-100 text-amber-900'],
  connecting: ['Connecting', 'bg-amber-100 text-amber-900'],
  connected: ['Connected', 'bg-emerald-100 text-emerald-900'],
  reconnecting: ['Reconnecting', 'bg-amber-100 text-amber-900'],
  closed: ['Disconnected', 'bg-red-100 text-red-800'],
  failed: ['Connection failed', 'bg-red-100 text-red-800'],
}
const KINDS = {
  local: [Wifi, 'Same local network'],
  direct: [Globe, 'Direct over the internet'],
  relay: [Server, 'Relayed through a TURN server'],
}

export default function StatusBar({ phase, info, onDisconnect }) {
  const [label, tone] = PHASES[phase] || ['Idle', 'bg-mist text-ink']
  const [KindIcon, kindLabel] = KINDS[info.kind] || []
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-mist px-4 py-3 text-sm">
      <span role="status" className={`rounded-full px-3 py-1 font-semibold ${tone}`}>{label}</span>
      {info.peer && <span className="flex items-center gap-1.5"><Smartphone size={15} aria-hidden /> {info.peer.name}</span>}
      {KindIcon && <span className="flex items-center gap-1.5 text-ink/70"><KindIcon size={15} aria-hidden /> {kindLabel}</span>}
      {info.security && (
        <span className="flex items-center gap-1.5 text-ink/70" title="Both devices should show the same code. If they differ, disconnect.">
          <ShieldCheck size={15} aria-hidden /> Encrypted · code <strong className="tabular-nums text-ink">{info.security}</strong>
        </span>
      )}
      <button type="button" onClick={onDisconnect} className="ml-auto inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-medium ring-1 ring-line hover:bg-white"><X size={14} aria-hidden /> Disconnect</button>
    </div>
  )
}
