import { sha256 } from '@noble/hashes/sha256'
import { toHex, shortId, formatBytes } from './format.js'

export const CHUNK = 64 * 1024 // one DataChannel message
export const BLOCK = 1024 * 1024 // read from disk 1 MB at a time, never the whole file
export const HIGH = 4 * 1024 * 1024 // pause when the channel's send buffer holds this much
export const WINDOW = 8 * 1024 * 1024 // max bytes sent but not yet written by the receiver
export const ACK_EVERY = 1024 * 1024
const MEM_LIMIT = 1.5 * 1024 * 1024 * 1024

export class TransferError extends Error {
  constructor(message, cancelled = false) { super(message); this.cancelled = cancelled }
}

/* ============================ SENDER ============================ */
export async function sendFiles(conn, items, hooks, signal) {
  const batch = shortId()
  let reply = null, declineReason = '', cancelled = false, closed = false, cur = null, acked = 0, last = performance.now()
  const done = {}
  let wake = null
  const poke = () => { const w = wake; wake = null; w?.() }
  const sleep = (ms) => new Promise((r) => { const t = setTimeout(r, ms); wake = () => { clearTimeout(t); r() } })
  const check = () => {
    if (cancelled) throw new TransferError('Transfer cancelled.', true)
    if (closed || conn.dc?.readyState !== 'open') throw new TransferError('Connection lost.')
  }
  const until = async (cond, msg, limit = 30000) => {
    while (!cond()) {
      check()
      if (performance.now() - last > limit) throw new TransferError(msg)
      await sleep(1000)
    }
  }
  const off = conn.listen((m) => {
    if (m.t === '_closed') closed = true
    else if (m.batch === batch && m.t === 'accept') reply = 'accept'
    else if (m.batch === batch && m.t === 'decline') { reply = 'decline'; declineReason = String(m.reason || '') }
    else if (m.batch === batch && m.t === 'cancel') cancelled = true
    else if (m.t === 'ack' && cur && m.id === cur.id) { acked = m.bytes; last = performance.now(); hooks.progress(cur.id, acked) }
    else if (m.t === 'done') done[m.id] = m
    poke()
  })
  const onAbort = () => { cancelled = true; poke() }
  signal.addEventListener('abort', onAbort)
  conn.dc?.addEventListener('bufferedamountlow', poke)

  let okCount = 0
  try {
    conn.send({ t: 'offer', batch, files: items.map(({ id, file }) => ({ id, name: file.name, size: file.size, type: file.type })) })
    items.forEach((i) => hooks.update(i.id, { status: 'waiting' }))
    await until(() => reply, 'The other device did not respond.', 120000)
    if (reply === 'decline') {
      items.forEach((i) => hooks.update(i.id, { status: 'declined', error: declineReason }))
      return { ok: 0, declined: true }
    }
    for (const it of items) {
      const { id, file } = it
      cur = { id }; acked = 0; last = performance.now()
      hooks.update(id, { status: 'sending' })
      const hash = sha256.create()
      let sent = 0
      conn.send({ t: 'start', id })
      for (let o = 0; o < file.size; o += BLOCK) {
        const buf = new Uint8Array(await file.slice(o, o + BLOCK).arrayBuffer())
        hash.update(buf)
        for (let p = 0; p < buf.length; p += CHUNK) {
          const part = buf.subarray(p, p + CHUNK)
          await until(() => conn.dc.bufferedAmount < HIGH && sent - acked < WINDOW, 'Transfer stalled. No progress for 30 seconds.')
          conn.dc.send(part)
          sent += part.length
          last = performance.now()
        }
      }
      conn.send({ t: 'end', id, hash: toHex(hash.digest()) })
      await until(() => done[id], 'The other device did not confirm the file.')
      if (done[id].ok) { hooks.progress(id, file.size); hooks.update(id, { status: 'done', verified: true }); okCount++ }
      else hooks.update(id, { status: 'failed', error: done[id].reason || 'The other device reported an error.' })
      cur = null
    }
    return { ok: okCount, declined: false }
  } catch (e) {
    if (cancelled) { try { conn.send({ t: 'cancel', batch }) } catch { /* closed */ } }
    throw e
  } finally {
    off()
    signal.removeEventListener('abort', onAbort)
    conn.dc?.removeEventListener('bufferedamountlow', poke)
  }
}

/* ============================ RECEIVER SINKS ============================ */
const sanitize = (n) => String(n || 'file').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '').slice(0, 180) || 'file'

function downloadBlob(blob, name) {
  const a = document.createElement('a')
  const u = URL.createObjectURL(blob)
  a.href = u; a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(u), 120000)
}

const streamWriter = (w) => ({ write: (u8) => w.write(u8), close: () => w.close(), abort: () => w.abort().catch(() => {}) })

async function uniqueName(dir, name) {
  const dot = name.lastIndexOf('.')
  const [base, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, '']
  for (let i = 0; i < 500; i++) {
    const n = i ? `${base} (${i})${ext}` : name
    try { await dir.getFileHandle(n) } catch { return n }
  }
  return `${base}-${Date.now()}${ext}`
}

const opfsOk = () =>
  typeof navigator !== 'undefined' && navigator.storage?.getDirectory &&
  typeof FileSystemFileHandle !== 'undefined' && 'createWritable' in FileSystemFileHandle.prototype

// Must be called straight from a click: the pickers need a user gesture.
export async function chooseSink(files) {
  const total = files.reduce((s, f) => s + f.size, 0)
  if (typeof window.showDirectoryPicker === 'function' && files.length > 1) {
    const dir = await window.showDirectoryPicker({ mode: 'readwrite' })
    return {
      describe: 'Saving straight to the folder you chose.',
      async open(meta) {
        const fh = await dir.getFileHandle(await uniqueName(dir, meta.name), { create: true })
        return streamWriter(await fh.createWritable())
      },
    }
  }
  if (typeof window.showSaveFilePicker === 'function' && files.length === 1) {
    const fh = await window.showSaveFilePicker({ suggestedName: files[0].name })
    return { describe: 'Saving straight to disk.', open: async () => streamWriter(await fh.createWritable()) }
  }
  if (opfsOk()) {
    return {
      describe: 'Staging in browser storage, then downloading each file.',
      async open(meta) {
        const root = await navigator.storage.getDirectory()
        const tmp = `fh-${shortId()}`
        const fh = await root.getFileHandle(tmp, { create: true })
        const w = await fh.createWritable()
        return {
          write: (u8) => w.write(u8),
          async close() { await w.close(); downloadBlob(await fh.getFile(), meta.name); setTimeout(() => root.removeEntry(tmp).catch(() => {}), 300000) },
          abort: async () => { await w.abort().catch(() => {}); root.removeEntry(tmp).catch(() => {}) },
        }
      },
    }
  }
  if (total > MEM_LIMIT) throw new Error(`This browser can only receive up to ${formatBytes(MEM_LIMIT)} at once. Use Chrome or Edge on a computer for larger files.`)
  return {
    describe: `Holding files in memory (limit ${formatBytes(MEM_LIMIT)}).`,
    open: async (meta) => {
      const parts = []
      return { write: async (u8) => { parts.push(u8) }, close: async () => downloadBlob(new Blob(parts, { type: meta.type || 'application/octet-stream' }), meta.name), abort: async () => { parts.length = 0 } }
    },
  }
}

export async function cleanupStaging() {
  try {
    const root = await navigator.storage?.getDirectory?.()
    if (!root) return
    for await (const name of root.keys()) if (name.startsWith('fh-')) await root.removeEntry(name).catch(() => {})
  } catch { /* unsupported */ }
}

/* ============================ RECEIVER ============================ */
export class Receiver {
  constructor(conn, hooks, { sink = chooseSink } = {}) {
    this.conn = conn; this.h = hooks; this.makeSink = sink
    this.offer = null; this.batch = null; this.cur = null
    conn.listen((m) => this.onControl(m))
    conn.onBinary = (b) => this.onBinary(b)
  }

  onControl(m) {
    if (m.t === 'offer') this.onOffer(m)
    else if (m.t === 'start') this.onStart(m)
    else if (m.t === 'end') this.onEnd(m)
    else if (m.t === 'cancel' && m.batch === this.batch) this.abortAll('Cancelled by the sender.')
    else if (m.t === '_closed') this.abortAll('Connection lost.')
  }

  onOffer(m) {
    const bad = !Array.isArray(m.files) || !m.files.length || m.files.length > 500 || m.files.some((f) => typeof f.id !== 'string' || !Number.isFinite(f.size) || f.size < 0)
    if (this.batch || this.offer || bad) { try { this.conn.send({ t: 'decline', batch: m.batch, reason: bad ? 'Invalid request.' : 'The other device is busy.' }) } catch { /* */ } return }
    const files = m.files.map((f) => ({ id: f.id, name: sanitize(f.name), size: f.size, type: String(f.type || '') }))
    this.offer = { batch: m.batch, files }
    this.h.onOffer({ batch: m.batch, files })
  }

  async accept() {
    const { batch, files } = this.offer
    let sink
    try { sink = await this.makeSink(files) } catch (e) {
      this.decline(e.name === 'AbortError' ? 'The receiver did not choose where to save.' : e.message)
      throw e
    }
    this.sink = sink; this.batch = batch; this.offer = null
    this.files = new Map(files.map((f) => [f.id, f])); this.finished = 0; this.okCount = 0
    this.conn.send({ t: 'accept', batch })
    return sink.describe
  }

  decline(reason = 'Declined.') {
    if (!this.offer) return
    try { this.conn.send({ t: 'decline', batch: this.offer.batch, reason }) } catch { /* */ }
    this.offer = null
  }

  cancel() {
    if (!this.batch) return
    try { this.conn.send({ t: 'cancel', batch: this.batch }) } catch { /* */ }
    this.abortAll('Cancelled.', true)
  }

  onStart(m) {
    const meta = this.files?.get(m.id)
    if (!meta || this.cur) return
    const cur = { id: m.id, meta, received: 0, written: 0, lastAck: 0, hash: sha256.create(), writer: null, failed: null }
    cur.chain = this.sink.open(meta).then((w) => { cur.writer = w }).catch((e) => { cur.failed = e.message || 'Could not create the file.' })
    this.cur = cur
    this.h.update(m.id, { status: 'receiving' })
  }

  onBinary(buf) {
    const cur = this.cur
    if (!cur) return
    const u8 = new Uint8Array(buf)
    cur.received += u8.length
    if (cur.received > cur.meta.size) { cur.failed ||= 'Received more data than announced.'; return }
    cur.hash.update(u8)
    cur.chain = cur.chain.then(async () => {
      if (cur.failed) return
      await cur.writer.write(u8)
      cur.written += u8.length
      this.h.progress(cur.id, cur.written)
      if (cur.written - cur.lastAck >= ACK_EVERY) { cur.lastAck = cur.written; this.conn.send({ t: 'ack', id: cur.id, bytes: cur.written }) }
    }).catch((e) => { cur.failed = e.message || 'Writing to disk failed.' })
  }

  async onEnd(m) {
    const cur = this.cur
    if (!cur || cur.id !== m.id) return
    this.cur = null
    await cur.chain
    let reason = cur.failed
    if (!reason && (cur.received !== cur.meta.size || toHex(cur.hash.digest()) !== m.hash)) reason = 'Integrity check failed. The file was not saved correctly.'
    if (!reason) { try { await cur.writer.close() } catch (e) { reason = e.message || 'Could not finish saving the file.' } }
    else await cur.writer?.abort()
    try { this.conn.send({ t: 'done', id: cur.id, ok: !reason, reason }) } catch { /* */ }
    this.h.update(cur.id, reason ? { status: 'failed', error: reason } : { status: 'done', verified: true })
    if (!reason) this.okCount++
    this.finishOne()
  }

  finishOne() {
    if (++this.finished >= this.files.size) {
      const r = { ok: this.okCount, failed: this.files.size - this.okCount }
      this.batch = null; this.files = null
      this.h.onBatchDone(r)
    }
  }

  async abortAll(reason, mine = false) {
    const cur = this.cur
    this.cur = null
    if (cur) { await cur.chain; await cur.writer?.abort() }
    if (this.files) {
      for (const [id] of this.files) this.h.update(id, { status: 'cancelled', error: reason, _onlyIfOpen: true })
      this.h.onBatchDone({ ok: this.okCount, failed: -1, reason, mine })
    }
    this.batch = null; this.files = null; this.offer = null
  }
}
