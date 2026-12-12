// FileHub signaling server. It only relays connection setup messages between two devices.
// File data never passes through it. Rooms live in memory and are deleted when a device leaves.
import { WebSocketServer } from 'ws'
import { createHmac, randomBytes } from 'node:crypto'

const PORT = Number(process.env.PORT || 8787)
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no 0/O/1/I
const ROOM_TTL_MS = 10 * 60 * 1000
const rooms = new Map() // code -> { code, peers: [ws], created }
const attempts = new Map() // ip -> { n, reset }

const newCode = () => {
  for (;;) {
    const b = randomBytes(8)
    const code = Array.from(b, (x) => ALPHABET[x % 32]).join('')
    if (!rooms.has(code)) return code
  }
}

// STUN always; TURN with short-lived credentials when TURN_URL and TURN_SECRET (coturn static-auth-secret) are set.
const iceServers = () => {
  const list = [{ urls: (process.env.STUN_URLS || 'stun:stun.l.google.com:19302').split(',') }]
  if (process.env.TURN_URL && process.env.TURN_SECRET) {
    const username = `${Math.floor(Date.now() / 1000) + 6 * 3600}:filehub`
    const credential = createHmac('sha1', process.env.TURN_SECRET).update(username).digest('base64')
    list.push({ urls: process.env.TURN_URL.split(','), username, credential })
  }
  return list
}

const limited = (ip) => {
  const now = Date.now()
  const a = attempts.get(ip)
  if (!a || a.reset < now) { attempts.set(ip, { n: 1, reset: now + 60000 }); return false }
  return ++a.n > 30
}

const send = (ws, obj) => ws.readyState === 1 && ws.send(JSON.stringify(obj))
const leave = (ws) => {
  const room = ws.room
  if (!room) return
  ws.room = null
  rooms.delete(room.code)
  for (const p of room.peers) if (p !== ws) { send(p, { type: 'peer-left' }); p.room = null }
}

const wss = new WebSocketServer({ port: PORT, maxPayload: 64 * 1024 })
wss.on('connection', (ws, req) => {
  const ip = req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket.remoteAddress
  ws.alive = true
  ws.on('pong', () => (ws.alive = true))
  ws.on('message', (raw) => {
    let m
    try { m = JSON.parse(raw.toString()) } catch { return send(ws, { type: 'error', reason: 'bad' }) }
    if (m.type === 'create') {
      if (ws.room || limited(ip)) return send(ws, { type: 'error', reason: ws.room ? 'bad' : 'rate-limited' })
      const room = { code: newCode(), peers: [ws], created: Date.now() }
      rooms.set(room.code, room)
      ws.room = room
      send(ws, { type: 'created', code: room.code, iceServers: iceServers() })
    } else if (m.type === 'join') {
      if (ws.room || limited(ip)) return send(ws, { type: 'error', reason: ws.room ? 'bad' : 'rate-limited' })
      const room = rooms.get(String(m.code || '').toUpperCase())
      if (!room) return send(ws, { type: 'error', reason: 'not-found' })
      if (room.peers.length !== 1) return send(ws, { type: 'error', reason: 'full' })
      room.peers.push(ws)
      ws.room = room
      send(ws, { type: 'joined', iceServers: iceServers() })
      send(room.peers[0], { type: 'peer-joined' })
    } else if (m.type === 'signal') {
      const other = ws.room?.peers.find((p) => p !== ws)
      if (other) send(other, { type: 'signal', data: m.data })
    }
  })
  ws.on('close', () => leave(ws))
  ws.on('error', () => {})
})

setInterval(() => {
  const now = Date.now()
  for (const room of rooms.values()) {
    if (room.peers.length === 1 && now - room.created > ROOM_TTL_MS) {
      send(room.peers[0], { type: 'error', reason: 'expired' })
      room.peers[0].close()
    }
  }
  for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue } ws.alive = false; ws.ping() }
}, 30000)

console.log(`FileHub signaling server listening on :${PORT}`)
