import { securityCode } from './format.js'

const defaultUrl = () => {
  const env = import.meta.env?.VITE_SIGNAL_URL
  return env || `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`
}
const FALLBACK_ICE = [{ urls: 'stun:stun.l.google.com:19302' }]
const REASONS = {
  'not-found': 'That code was not found. Check it and try again.',
  full: 'That code is already in use by two devices.',
  'rate-limited': 'Too many attempts. Wait a minute and try again.',
  expired: 'The code expired. Create a new one.',
  bad: 'The signaling server rejected the request.',
}

// Signaling (WebSocket) + RTCPeerConnection + one ordered, reliable DataChannel.
// The device that creates the code is the WebRTC offerer. Data is encrypted by DTLS.
export class Connection {
  constructor(handlers = {}, { signalUrl } = {}) {
    this.h = handlers
    this.url = signalUrl || defaultUrl()
    this.listeners = new Set()
    this.onBinary = null
    this.phase = 'idle'
    this.closing = false
    this.attempts = 0
    this.sig = Promise.resolve()
    this.ice = FALLBACK_ICE
  }

  get dc() { return this.channel }
  listen(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn) }
  emit(m) { for (const fn of [...this.listeners]) fn(m) }
  setPhase(phase, message = '') { this.phase = phase; this.h.onStatus?.({ phase, message }) }
  signal(data) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ type: 'signal', data })) }

  send(obj) {
    if (this.channel?.readyState !== 'open') throw new Error('Not connected.')
    this.channel.send(JSON.stringify(obj))
  }

  open(role, code = '') {
    this.role = role
    this.setPhase('signaling')
    let ws
    try { ws = new WebSocket(this.url) } catch { return this.fail('Could not reach the signaling server.') }
    this.ws = ws
    ws.onopen = () => ws.send(JSON.stringify(role === 'create' ? { type: 'create' } : { type: 'join', code: code.trim().toUpperCase() }))
    ws.onerror = () => {}
    ws.onclose = () => {
      if (this.closing) return
      if (['signaling', 'waiting', 'connecting'].includes(this.phase)) this.fail('Lost contact with the signaling server. Is it running?')
    }
    ws.onmessage = (e) => {
      let m
      try { m = JSON.parse(e.data) } catch { return }
      if (m.type === 'created') { this.ice = m.iceServers || FALLBACK_ICE; this.h.onCode?.(m.code); this.setPhase('waiting') }
      else if (m.type === 'joined') { this.ice = m.iceServers || FALLBACK_ICE; this.setPhase('connecting'); this.makePeer(false) }
      else if (m.type === 'peer-joined') { this.setPhase('connecting'); this.makePeer(true) }
      else if (m.type === 'signal') this.sig = this.sig.then(() => this.onSignal(m.data)).catch((err) => this.fail(`Connection setup failed: ${err.message}`))
      else if (m.type === 'peer-left') { this.teardown(); this.setPhase('closed', 'The other device disconnected.') }
      else if (m.type === 'error') this.fail(REASONS[m.reason] || 'Signaling error.')
    }
  }

  makePeer(offerer) {
    const pc = new RTCPeerConnection({ iceServers: this.ice })
    this.pc = pc
    this.offerer = offerer
    pc.onicecandidate = (e) => e.candidate && this.signal({ candidate: e.candidate })
    pc.oniceconnectionstatechange = () => this.onIce()
    if (offerer) { this.bind(pc.createDataChannel('files')); this.negotiate().catch((e) => this.fail(e.message)) }
    else pc.ondatachannel = (e) => this.bind(e.channel)
  }

  async negotiate(opts) {
    const offer = await this.pc.createOffer(opts)
    await this.pc.setLocalDescription(offer)
    this.signal({ sdp: this.pc.localDescription })
  }

  async onSignal(d) {
    const pc = this.pc
    if (!pc || !d) return
    if (d.sdp) {
      await pc.setRemoteDescription(d.sdp)
      if (d.sdp.type === 'offer') {
        await pc.setLocalDescription(await pc.createAnswer())
        this.signal({ sdp: pc.localDescription })
      }
    } else if (d.candidate) {
      try { await pc.addIceCandidate(d.candidate) } catch { /* stale candidate */ }
    }
  }

  bind(dc) {
    this.channel = dc
    dc.binaryType = 'arraybuffer'
    dc.bufferedAmountLowThreshold = 2 * 1024 * 1024
    dc.onopen = () => { clearTimeout(this.failTimer); this.setPhase('connected'); this.measure(); this.h.onOpen?.() }
    dc.onmessage = (e) => {
      if (typeof e.data === 'string') { try { this.emit(JSON.parse(e.data)) } catch { /* ignore */ } }
      else this.onBinary?.(e.data)
    }
    dc.onclose = () => {
      this.emit({ t: '_closed' })
      if (!this.closing && this.phase !== 'closed' && this.phase !== 'failed') this.setPhase('closed', 'The connection was closed.')
    }
  }

  onIce() {
    const s = this.pc?.iceConnectionState
    if (s === 'connected' || s === 'completed') {
      clearTimeout(this.rt); clearTimeout(this.failTimer)
      if (this.channel?.readyState === 'open') this.setPhase('connected')
      this.measure()
    } else if (s === 'disconnected') {
      this.setPhase('reconnecting', 'Connection interrupted. Trying to reconnect.')
      this.rt = setTimeout(() => this.restart(), 3000)
      this.armFail()
    } else if (s === 'failed') { this.restart(); this.armFail() }
  }

  armFail() {
    clearTimeout(this.failTimer)
    this.failTimer = setTimeout(() => this.fail('The connection was lost and could not be restored.'), 25000)
  }

  restart() {
    if (!this.offerer || !this.pc || this.attempts >= 5 || this.ws?.readyState !== 1) return
    this.attempts++
    this.pc.restartIce()
    this.negotiate({ iceRestart: true }).catch(() => {})
  }

  async measure() {
    try {
      const st = await this.pc.getStats()
      let pair
      st.forEach((r) => { if (r.type === 'transport' && r.selectedCandidatePairId) pair = st.get(r.selectedCandidatePairId) })
      if (!pair) st.forEach((r) => { if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') pair = r })
      const info = {}
      if (pair) {
        const t = [st.get(pair.localCandidateId)?.candidateType, st.get(pair.remoteCandidateId)?.candidateType]
        info.kind = t.includes('relay') ? 'relay' : t.every((x) => x === 'host') ? 'local' : 'direct'
      }
      if (!this.sec && this.pc.localDescription && this.pc.remoteDescription) {
        this.sec = securityCode(this.pc.localDescription.sdp, this.pc.remoteDescription.sdp)
        info.security = this.sec
      }
      if (Object.keys(info).length) this.h.onInfo?.(info)
    } catch { /* stats unavailable */ }
  }

  teardown() {
    clearTimeout(this.rt); clearTimeout(this.failTimer)
    try { this.channel?.close() } catch { /* */ }
    try { this.pc?.close() } catch { /* */ }
  }

  fail(message) { this.teardown(); try { this.ws?.close() } catch { /* */ } this.setPhase('failed', message) }

  close() {
    this.closing = true
    this.teardown()
    try { this.ws?.close() } catch { /* */ }
    this.phase = 'idle'
  }
}
