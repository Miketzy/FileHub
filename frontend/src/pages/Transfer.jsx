import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ArrowLeftRight, Send, Download, AlertTriangle, CheckCircle2, X } from 'lucide-react'
import { useTransfer } from '../hooks/useTransfer.js'
import StatusBar from '../components/transfer/StatusBar.jsx'
import PairingPanel from '../components/transfer/PairingPanel.jsx'
import FileQueue from '../components/transfer/FileQueue.jsx'
import TransferList from '../components/transfer/TransferList.jsx'
import { formatBytes } from '../lib/transfer/format.js'

const linkCode = () => /[#&]c=([A-Za-z0-9]{8})/.exec(location.hash)?.[1]?.toUpperCase() || ''

export default function Transfer() {
  const t = useTransfer()
  const pending = useRef(linkCode())
  const { mode, status, info } = t
  const live = ['connected', 'reconnecting'].includes(status.phase)
  const conflict = live && info.peer && info.peer.mode === mode

  useEffect(() => { if (!t.toast) return; const id = setTimeout(t.dismissToast, 8000); return () => clearTimeout(id) }, [t.toast]) // eslint-disable-line react-hooks/exhaustive-deps

  const start = (m) => {
    if (pending.current) { const c = pending.current; pending.current = ''; history.replaceState(null, '', location.pathname); t.connect('join', m, c) }
    else t.selectMode(m)
  }

  return (
    <section className="mx-auto max-w-4xl px-5 py-10 sm:py-14">
      <Link to="/" className="inline-flex items-center gap-1 text-sm font-medium text-ink/60 hover:text-ink"><ChevronLeft size={16} aria-hidden /> Back to dashboard</Link>
      <div className="mt-5 flex items-center gap-4">
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-signal-soft text-signal"><ArrowLeftRight size={28} aria-hidden /></span>
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">File transfer</h1>
          <p className="mt-1 text-sm text-ink/65">Direct, encrypted, device to device. Phone, PC, in any combination.</p>
        </div>
      </div>

      {t.toast && (
        <p role="status" className="mt-5 flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          <CheckCircle2 size={18} aria-hidden /> {t.toast.text}
          <button type="button" onClick={t.dismissToast} aria-label="Dismiss" className="ml-auto"><X size={16} /></button>
        </p>
      )}

      {!mode && (
        <div className="mt-8">
          {pending.current && <p className="mb-4 rounded-xl bg-signal-soft px-4 py-3 text-sm">You opened a connection link. Choose what this device will do and it will connect.</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            {[['send', Send, 'Send files', 'Choose files on this device and send them.'], ['receive', Download, 'Receive files', 'Accept files sent from another device.']].map(([m, Icon, title, text]) => (
              <button key={m} type="button" onClick={() => start(m)} className="rounded-3xl p-7 text-left ring-1 ring-line transition-transform hover:-translate-y-1 hover:shadow-lg">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-signal-soft text-signal"><Icon size={24} aria-hidden /></span>
                <h2 className="mt-5 font-display text-2xl font-bold">{title}</h2>
                <p className="mt-1 text-ink/65">{text}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {mode && (
        <div className="mt-8 space-y-5">
          {(live || ['connecting', 'waiting'].includes(status.phase)) && <StatusBar phase={status.phase} info={info} onDisconnect={t.disconnect} />}

          {!live && (
            <>
              <PairingPanel mode={mode} code={t.code} phase={status.phase} message={status.message}
                onCreate={() => t.connect('create', mode)} onJoin={(c) => t.connect('join', mode, c)} />
              <button type="button" onClick={t.disconnect} className="text-sm font-medium text-ink/60 hover:text-ink">Back</button>
            </>
          )}

          {live && (
            <>
              {conflict && (
                <p role="alert" className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  <AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden /> Both devices chose to {mode}. One device needs to receive. Disconnect and pick the other mode on one of them.
                </p>
              )}
              {status.message && <p role="status" className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{status.message}</p>}

              {mode === 'send' && <FileQueue queue={t.queue} onAdd={t.addFiles} onRemove={t.removeQueued} onSend={t.send} disabled={t.busy || status.phase !== 'connected'} />}

              {mode === 'receive' && !t.offer && !t.rows.length && <p className="rounded-2xl bg-mist px-5 py-8 text-center text-ink/65">Connected. Waiting for the other device to choose files.</p>}
              {t.offer && (
                <div className="rounded-3xl p-6 ring-2 ring-signal" role="alertdialog" aria-label="Incoming files">
                  <h2 className="font-display text-xl font-bold">Incoming files</h2>
                  <p className="mt-1 text-sm text-ink/65">{info.peer?.name || 'The other device'} wants to send {t.offer.files.length} file{t.offer.files.length === 1 ? '' : 's'} ({formatBytes(t.offer.files.reduce((s, f) => s + f.size, 0))}).</p>
                  <ul className="mt-3 max-h-40 overflow-auto text-sm">{t.offer.files.map((f) => <li key={f.id} className="flex justify-between gap-3 py-1"><span className="truncate">{f.name}</span><span className="shrink-0 text-ink/60">{formatBytes(f.size)}</span></li>)}</ul>
                  <div className="mt-4 flex gap-3">
                    <button type="button" onClick={t.accept} className="rounded-xl bg-signal px-5 py-2.5 text-sm font-semibold text-white">Accept and choose where to save</button>
                    <button type="button" onClick={t.decline} className="rounded-xl px-5 py-2.5 text-sm font-semibold ring-1 ring-line">Decline</button>
                  </div>
                </div>
              )}
              {t.saveNote && <p className="text-xs text-ink/60">{t.saveNote}</p>}
              <TransferList rows={t.rows} onCancel={t.cancel} />
            </>
          )}
          {!live && ['failed', 'closed'].includes(status.phase) && t.rows.length > 0 && <TransferList rows={t.rows} onCancel={t.cancel} />}
        </div>
      )}
    </section>
  )
}
