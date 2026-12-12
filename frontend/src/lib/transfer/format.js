import { sha256 } from '@noble/hashes/sha256'

export const formatBytes = (n) => {
  if (!Number.isFinite(n)) return '—'
  const u = ['B', 'KB', 'MB', 'GB', 'TB']
  let i = 0
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++ }
  return `${i === 0 || n >= 100 ? Math.round(n) : n.toFixed(1)} ${u[i]}`
}
export const formatSpeed = (bps) => (bps > 0 ? `${(bps / 1048576).toFixed(bps >= 10485760 ? 1 : 2)} MB/s` : '—')
export const formatEta = (s) => {
  if (s == null || !Number.isFinite(s)) return '—'
  s = Math.max(0, Math.round(s))
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
}

// Speed from real byte counts over a sliding window.
export class SpeedMeter {
  constructor(windowMs = 3000) { this.windowMs = windowMs; this.s = [] }
  record(bytes, now = performance.now()) {
    this.s.push([now, bytes])
    while (this.s.length > 2 && this.s[1][0] < now - this.windowMs) this.s.shift()
  }
  get speed() {
    if (this.s.length < 2) return 0
    const [t0, b0] = this.s[0], [t1, b1] = this.s[this.s.length - 1]
    return t1 > t0 ? Math.max(0, (b1 - b0) / ((t1 - t0) / 1000)) : 0
  }
}

export const toHex = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, '0')).join('')
export const shortId = () => toHex(crypto.getRandomValues(new Uint8Array(8)))

export function deviceName() {
  const ua = navigator.userAgent
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Device'
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser'
  return `${os} · ${br}`
}

// Short code both devices can compare: derived from the two DTLS certificate fingerprints.
export function securityCode(localSdp, remoteSdp) {
  const fp = (s) => /a=fingerprint:\S+ (\S+)/.exec(s || '')?.[1]
  const a = fp(localSdp), b = fp(remoteSdp)
  if (!a || !b) return null
  const h = sha256(new TextEncoder().encode([a, b].sort().join('|')))
  const n = ((h[0] << 24) | (h[1] << 16) | (h[2] << 8) | h[3]) >>> 0
  const s = String(n % 1000000).padStart(6, '0')
  return `${s.slice(0, 3)} ${s.slice(3)}`
}
