import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Copy, Check, Loader2, QrCode, Keyboard } from 'lucide-react'

export default function PairingPanel({ mode, code, phase, message, onCreate, onJoin }) {
  const [tab, setTab] = useState('show')
  const [input, setInput] = useState('')
  const [qr, setQr] = useState('')
  const [copied, setCopied] = useState(false)
  const link = code ? `${location.origin}/transfer#c=${code}` : ''
  const busy = ['signaling', 'connecting'].includes(phase)

  useEffect(() => {
    if (!link) { setQr(''); return }
    QRCode.toDataURL(link, { margin: 1, width: 240, errorCorrectionLevel: 'M' }).then(setQr).catch(() => setQr(''))
  }, [link])

  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch { /* clipboard blocked */ }
  }
  const tabBtn = (id, Icon, label) => (
    <button type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
      className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold ${tab === id ? 'bg-ink text-white' : 'ring-1 ring-line'}`}>
      <Icon size={16} aria-hidden /> {label}
    </button>
  )

  return (
    <div className="rounded-3xl p-6 ring-1 ring-line">
      <p className="text-ink/70">{mode === 'send' ? 'Connect to the device that will receive your files.' : 'Connect to the device that will send you files.'} Show a code on one device and enter it on the other.</p>
      <div role="tablist" className="mt-5 flex gap-2">{tabBtn('show', QrCode, 'Show QR code')}{tabBtn('enter', Keyboard, 'Enter a code')}</div>

      {tab === 'show' ? (
        <div className="mt-6">
          {!code ? (
            <button type="button" onClick={onCreate} disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-signal px-5 py-3 text-sm font-semibold text-white disabled:opacity-60">
              {busy && <Loader2 size={16} className="animate-spin" aria-hidden />} Create QR code
            </button>
          ) : (
            <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
              {qr ? <img src={qr} alt={`QR code for connection code ${code}`} width="240" height="240" className="rounded-2xl ring-1 ring-line" /> : <div className="h-60 w-60 rounded-2xl bg-mist" />}
              <div className="text-center sm:text-left">
                <p className="text-sm text-ink/60">Scan with the other device's camera, or enter this code:</p>
                <p className="mt-1 font-display text-4xl font-bold tracking-[0.15em]">{code}</p>
                <button type="button" onClick={copy} className="mt-4 inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ring-1 ring-line">
                  {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />} {copied ? 'Copied' : 'Copy link'}
                </button>
                <p className="mt-4 flex items-center gap-2 text-sm text-ink/60" role="status"><Loader2 size={14} className="animate-spin" aria-hidden /> Waiting for the other device. The code expires in 10 minutes.</p>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-6 flex max-w-sm gap-2">
          <input value={input} onChange={(e) => setInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} maxLength={8} placeholder="8-character code" aria-label="Connection code"
            className="min-w-0 flex-1 rounded-xl px-4 py-3 font-display text-lg uppercase tracking-widest ring-1 ring-line" />
          <button type="button" onClick={() => onJoin(input)} disabled={input.length !== 8 || busy} className="inline-flex items-center gap-2 rounded-xl bg-signal px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden />} Connect
          </button>
        </div>
      )}
      {message && ['failed', 'closed'].includes(phase) && <p role="alert" className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{message}</p>}
    </div>
  )
}
