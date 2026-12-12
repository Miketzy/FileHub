import { useCallback, useEffect, useRef, useState } from 'react'
import { Connection } from '../lib/transfer/connection.js'
import { Receiver, sendFiles, cleanupStaging } from '../lib/transfer/fileTransfer.js'
import { SpeedMeter, deviceName, shortId } from '../lib/transfer/format.js'

const ACTIVE = ['sending', 'receiving']
const CLOSED = ['done', 'failed', 'declined', 'cancelled']
const row = (id, name, size, dir) => ({ id, name, size, dir, status: 'waiting', bytes: 0, speed: 0, eta: null, error: '', verified: false })

export function useTransfer() {
  const [mode, setMode] = useState(null) // 'send' | 'receive'
  const [status, setStatus] = useState({ phase: 'idle', message: '' })
  const [code, setCode] = useState('')
  const [info, setInfo] = useState({ kind: null, security: null, peer: null })
  const [queue, setQueue] = useState([])
  const [rows, setRows] = useState([])
  const [offer, setOffer] = useState(null)
  const [saveNote, setSaveNote] = useState('')
  const [toast, setToast] = useState(null)
  const r = useRef({ conn: null, recv: null, abort: null, meters: new Map(), bytes: new Map() })

  const notify = useCallback((text) => {
    setToast({ text, id: shortId() })
    try { if (document.hidden && Notification.permission === 'granted') new Notification('FileHub', { body: text }) } catch { /* unsupported */ }
  }, [])
  const askNotify = () => { try { if (Notification.permission === 'default') Notification.requestPermission() } catch { /* unsupported */ } }

  const update = useCallback((id, patch) => {
    const { _onlyIfOpen, ...p } = patch
    if (ACTIVE.includes(p.status)) {
      const m = new SpeedMeter(); m.record(0)
      r.current.meters.set(id, m); r.current.bytes.set(id, 0)
    } else if (p.status) {
      r.current.meters.delete(id); p.speed = 0; p.eta = null
    }
    setRows((rs) => rs.map((x) => (x.id === id && !(_onlyIfOpen && CLOSED.includes(x.status)) ? { ...x, ...p } : x)))
  }, [])

  const progress = useCallback((id, bytes) => {
    r.current.bytes.set(id, bytes)
    r.current.meters.get(id)?.record(bytes)
    setRows((rs) => rs.map((x) => (x.id === id ? { ...x, bytes } : x)))
  }, [])

  // Speed and ETA come from real byte counters. Sampling twice a second lets the speed fall to 0 if data stops.
  useEffect(() => {
    const t = setInterval(() => {
      const { meters, bytes } = r.current
      if (!meters.size) return
      setRows((rs) => rs.map((x) => {
        const m = meters.get(x.id)
        if (!m) return x
        const b = bytes.get(x.id) ?? x.bytes
        m.record(b)
        return { ...x, speed: m.speed, eta: m.speed > 0 ? (x.size - b) / m.speed : null }
      }))
    }, 500)
    return () => clearInterval(t)
  }, [])

  useEffect(() => { cleanupStaging(); const c = r.current; return () => { c.abort?.abort(); c.conn?.close() } }, [])

  const connect = useCallback((role, chosenMode, joinCode = '') => {
    r.current.conn?.close()
    setMode(chosenMode); setCode(''); setInfo({ kind: null, security: null, peer: null })
    setRows([]); setQueue([]); setOffer(null); setSaveNote('')
    const conn = new Connection({
      onStatus: setStatus,
      onCode: setCode,
      onInfo: (i) => setInfo((p) => ({ ...p, ...i })),
      onOpen: () => conn.send({ t: 'hello', mode: chosenMode, name: deviceName() }),
    })
    conn.listen((m) => {
      if (m.t === 'hello') setInfo((p) => ({ ...p, peer: { name: String(m.name || 'Unknown device').slice(0, 60), mode: m.mode } }))
    })
    r.current.conn = conn
    r.current.recv = new Receiver(conn, {
      onOffer: setOffer, update, progress,
      onBatchDone: (s) => {
        setOffer(null)
        if (s.failed === 0) notify(`Received ${s.ok} file${s.ok === 1 ? '' : 's'}.`)
        else if (s.failed > 0) notify(`Received ${s.ok} file${s.ok === 1 ? '' : 's'}. ${s.failed} failed.`)
      },
    })
    conn.open(role, joinCode)
  }, [update, progress, notify])

  const addFiles = useCallback((list) => {
    const items = Array.from(list || []).map((file) => ({ id: shortId(), file }))
    setQueue((q) => [...q, ...items])
  }, [])
  const removeQueued = useCallback((id) => setQueue((q) => q.filter((i) => i.id !== id)), [])

  const send = useCallback(async () => {
    const conn = r.current.conn
    const items = queue
    if (!items.length || !conn) return
    askNotify()
    setQueue([])
    setRows((rs) => [...rs, ...items.map((i) => row(i.id, i.file.name, i.file.size, 'send'))])
    const ac = new AbortController()
    r.current.abort = ac
    try {
      const res = await sendFiles(conn, items, { update, progress }, ac.signal)
      if (!res.declined) notify(res.ok === items.length ? `Sent ${res.ok} file${res.ok === 1 ? '' : 's'}.` : `Sent ${res.ok} of ${items.length} files.`)
    } catch (e) {
      const ids = new Set(items.map((i) => i.id))
      setRows((rs) => rs.map((x) => (ids.has(x.id) && !CLOSED.includes(x.status) ? { ...x, status: e.cancelled ? 'cancelled' : 'failed', error: e.message, speed: 0, eta: null } : x)))
      ids.forEach((id) => r.current.meters.delete(id))
    }
    r.current.abort = null
  }, [queue, update, progress, notify])

  const accept = useCallback(async () => {
    const recv = r.current.recv
    const o = offer
    if (!recv || !o) return
    try {
      const note = await recv.accept() // first await is the folder/file picker, so it stays inside the click
      askNotify()
      setSaveNote(note)
      setOffer(null)
      setRows((rs) => [...rs, ...o.files.map((f) => row(f.id, f.name, f.size, 'receive'))])
    } catch (e) {
      setOffer(null)
      if (e.name !== 'AbortError') setStatus((s) => ({ ...s, message: e.message }))
    }
  }, [offer])

  const decline = useCallback(() => { r.current.recv?.decline(); setOffer(null) }, [])
  const cancel = useCallback(() => { if (r.current.abort) r.current.abort.abort(); else r.current.recv?.cancel() }, [])
  const disconnect = useCallback(() => {
    r.current.abort?.abort(); r.current.conn?.close(); r.current.conn = null
    setMode(null); setStatus({ phase: 'idle', message: '' }); setCode(''); setRows([]); setQueue([]); setOffer(null)
    setInfo({ kind: null, security: null, peer: null })
  }, [])

  const selectMode = useCallback((m) => setMode(m), [])

  return { mode, selectMode, status, code, info, queue, rows, offer, saveNote, toast, connect, addFiles, removeQueued, send, accept, decline, cancel, disconnect, dismissToast: () => setToast(null), busy: rows.some((x) => ACTIVE.includes(x.status) || x.status === 'waiting') }
}
