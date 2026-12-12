// Node end-to-end test: real WebRTC DataChannels (node-datachannel), real signaling server,
// the actual Connection / sendFiles / Receiver code. Not part of the app bundle.
import { spawn } from 'node:child_process'
import { randomBytes, createHash } from 'node:crypto'
import { RTCPeerConnection } from 'node-datachannel/polyfill'
import { WebSocket } from '../../services/signaling/node_modules/ws/wrapper.mjs'
globalThis.RTCPeerConnection = RTCPeerConnection
globalThis.WebSocket = WebSocket
const { Connection } = await import('../src/lib/transfer/connection.js')
const { sendFiles, Receiver } = await import('../src/lib/transfer/fileTransfer.js')

const server = spawn('node', ['../services/signaling/server.js'], { env: { ...process.env, PORT: '8799' }, stdio: 'inherit' })
await new Promise((r) => setTimeout(r, 800))
const url = 'ws://localhost:8799/ws'
const wait = (fn, ms = 15000) => new Promise((res, rej) => { const t0 = Date.now(); const i = setInterval(() => { if (fn()) { clearInterval(i); res() } else if (Date.now() - t0 > ms) { clearInterval(i); rej(new Error('timeout')) } }, 50) })
let fail = 0
const ok = (c, m) => { console.log(c ? 'PASS' : 'FAIL', m); if (!c) fail++ }

async function pair() {
  let code = '', phaseA = '', phaseB = ''
  const a = new Connection({ onCode: (c) => (code = c), onStatus: (s) => (phaseA = s.phase) }, { signalUrl: url })
  const b = new Connection({ onStatus: (s) => (phaseB = s.phase) }, { signalUrl: url })
  a.open('create')
  await wait(() => code)
  b.open('join', code)
  await wait(() => phaseA === 'connected' && phaseB === 'connected')
  return { a, b, code }
}

const mkFile = (bytes, name) => new File([bytes], name, { type: 'application/octet-stream' })
const sha = (u8) => createHash('sha256').update(u8).digest('hex')

try {
  const { a, b } = await pair()
  ok(true, 'paired over signaling + WebRTC')
  await new Promise((r) => setTimeout(r, 500))
  const out = new Map() // id -> chunks
  const recvRows = {}, offers = []
  const sink = async () => ({ describe: 'test', open: async (meta) => { const parts = []; out.set(meta.id, parts); return { write: async (u8) => { parts.push(Buffer.from(u8)) }, close: async () => {}, abort: async () => {} } } })
  const rx = new Receiver(b, {
    onOffer: (o) => { offers.push(o); rx.accept() },
    update: (id, p) => { recvRows[id] = { ...recvRows[id], ...p } }, progress: () => {}, onBatchDone: () => {},
  }, { sink })

  const big = randomBytes(40 * 1024 * 1024 + 123)
  const small = randomBytes(1)
  const empty = new Uint8Array(0)
  const items = [{ id: 'f1', file: mkFile(big, 'big.bin') }, { id: 'f2', file: mkFile(small, 's.bin') }, { id: 'f3', file: mkFile(empty, 'e.bin') }]
  const prog = []; const rows = {}
  const t0 = performance.now()
  const res = await sendFiles(a, items, { update: (id, p) => (rows[id] = { ...rows[id], ...p }), progress: (id, bytes) => id === 'f1' && prog.push(bytes) }, new AbortController().signal)
  const secs = (performance.now() - t0) / 1000
  ok(res.ok === 3, `3 of 3 files confirmed by receiver (got ${res.ok})`)
  ok(sha(Buffer.concat(out.get('f1'))) === sha(big), 'big file bytes identical (sha256)')
  ok(sha(Buffer.concat(out.get('f2'))) === sha(small), 'small file identical')
  ok(Buffer.concat(out.get('f3')).length === 0, 'empty file handled')
  ok(rows.f1.status === 'done' && rows.f1.verified && recvRows.f1.status === 'done', 'both sides report done + verified')
  ok(prog.length > 5 && prog.every((v, i) => i === 0 || v >= prog[i - 1]), `progress monotonic (${prog.length} updates)`)
  console.log(`   ${(big.length / 1048576 / secs).toFixed(1)} MB/s over loopback`)

  // cancel mid-transfer from the sender
  const big2 = randomBytes(60 * 1024 * 1024)
  const ac = new AbortController(); const r2 = {}
  setTimeout(() => ac.abort(), 600)
  let err
  await sendFiles(a, [{ id: 'g1', file: mkFile(big2, 'g.bin') }], { update: (id, p) => (r2[id] = { ...r2[id], ...p }), progress: () => {} }, ac.signal).catch((e) => (err = e))
  ok(err?.cancelled, 'sender cancel throws cancelled')
  await new Promise((r) => setTimeout(r, 500))
  ok(recvRows.g1?.status === 'cancelled', `receiver marked cancelled (${recvRows.g1?.status})`)

  // integrity failure is detected: corrupt a byte at the receiver sink
  let corrupt = true
  const badSink = async () => ({ describe: 't', open: async () => ({ write: async () => {}, close: async () => {}, abort: async () => {} }) })
  rx.makeSink = badSink
  const r3 = {}
  rx.h.update = (id, p) => { recvRows[id] = { ...recvRows[id], ...p } }
  // flip: tamper with the stream by wrapping onBinary
  const orig = b.onBinary
  b.onBinary = (buf) => { if (corrupt) { const u = new Uint8Array(buf); u[0] ^= 0xff; corrupt = false } orig(buf) }
  const res3 = await sendFiles(a, [{ id: 'h1', file: mkFile(randomBytes(200000), 'h.bin') }], { update: (id, p) => (r3[id] = { ...r3[id], ...p }), progress: () => {} }, new AbortController().signal)
  ok(res3.ok === 0 && r3.h1.status === 'failed', `tampered data rejected (${r3.h1.status}: ${r3.h1.error})`)

  // wrong code
  let st = ''
  const c = new Connection({ onStatus: (s) => (st = s.phase + ':' + s.message) }, { signalUrl: url })
  c.open('join', 'ZZZZZZZZ')
  await wait(() => st.startsWith('failed'))
  ok(/not found/.test(st), `bad code rejected (${st})`)
  a.close(); b.close()
} catch (e) { console.error(e); fail++ }
server.kill()
console.log(fail ? `\n${fail} FAILED` : '\nALL PASSED')
process.exit(fail ? 1 : 0)
