// All conversion network calls live here. Needs the Laravel API at VITE_API_URL (no keys in the browser).
import { ConverterError } from '../lib/converter/rules.js'

const API = import.meta.env?.VITE_API_URL
export const apiConfigured = Boolean(API)

const MESSAGES = {
  password_protected: 'This file is password-protected. Remove the password, then try again.',
  corrupted: 'This file could not be read. It may be damaged.',
  unreadable: 'This file could not be opened. It may be damaged or password-protected.',
  unsupported: 'This file type is not supported for this conversion.',
  too_large: 'This file is too large.',
  busy: 'The server is busy right now. Try again in a moment.',
  unavailable: 'The conversion service is not available on the server.',
  conversion_failed: 'The conversion failed. Try a different file.',
}

export async function getCapabilities(signal) {
  if (!API) return { configured: false, reachable: false }
  try {
    const res = await fetch(`${API}/api/converter/health`, { signal, headers: { Accept: 'application/json' } })
    if (!res.ok) throw new Error('bad status')
    const d = await res.json()
    return { configured: true, reachable: true, wordToPdf: Boolean(d.libreoffice), pdfToWord: Boolean(d.pdf2docx) }
  } catch {
    return { configured: true, reachable: false }
  }
}

// Resolves with the converted file as a Blob.
// onPhase('uploading' | 'converting' | 'downloading'); onProgress(phase, 0..1) only for phases the browser can measure.
export function convertFile({ file, target, onPhase, onProgress, signal }) {
  return new Promise((resolve, reject) => {
    if (!API) return reject(new ConverterError('no_backend', 'The conversion server is not configured. Set VITE_API_URL in frontend/.env and restart.'))
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${API}/api/convert`)
    xhr.responseType = 'blob'
    xhr.timeout = 5 * 60 * 1000
    const body = new FormData()
    body.append('file', file)
    body.append('target', target)

    onPhase?.('uploading')
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.('uploading', e.loaded / e.total)
    xhr.upload.onload = () => onPhase?.('converting') // upload finished, server is working
    xhr.onreadystatechange = () => { if (xhr.readyState === 2 && xhr.status === 200) onPhase?.('downloading') }
    xhr.onprogress = (e) => e.lengthComputable && onProgress?.('downloading', e.loaded / e.total)

    xhr.onload = async () => {
      if (xhr.status === 200 && xhr.response?.size > 0) return resolve(xhr.response)
      let code = 'conversion_failed', message = ''
      try {
        const j = JSON.parse(await xhr.response.text())
        code = j.code || code; message = j.message || ''
      } catch {
        if (xhr.status === 413) code = 'too_large'
        else if (xhr.status === 429) code = 'busy'
        else if (xhr.status === 503) code = 'unavailable'
      }
      reject(new ConverterError(code, message || MESSAGES[code] || MESSAGES.conversion_failed))
    }
    xhr.onerror = () => reject(new ConverterError('network', 'Could not reach the conversion server. Check your connection and that the backend is running.'))
    xhr.ontimeout = () => reject(new ConverterError('timeout', 'The conversion took too long and was stopped. Try a smaller file.'))
    xhr.onabort = () => reject(new ConverterError('aborted', 'Conversion cancelled.'))
    signal?.addEventListener('abort', () => xhr.abort(), { once: true })
    xhr.send(body)
  })
}
