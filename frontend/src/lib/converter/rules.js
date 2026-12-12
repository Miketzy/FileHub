export const MAX_MB = 25

export const MODES = {
  'word-to-pdf': { id: 'word-to-pdf', label: 'Word to PDF', accept: ['.doc', '.docx'], target: 'pdf', outLabel: 'PDF' },
  'pdf-to-word': { id: 'pdf-to-word', label: 'PDF to Word', accept: ['.pdf'], target: 'docx', outLabel: 'Word' },
}

export class ConverterError extends Error {
  constructor(code, message) { super(message); this.code = code }
}

export const extOf = (name) => { const i = name.lastIndexOf('.'); return i < 0 ? '' : name.slice(i).toLowerCase() }
export const baseOf = (name) => { const i = name.lastIndexOf('.'); return (i > 0 ? name.slice(0, i) : name) || 'converted' }
export const formatSize = (n) => {
  const u = ['B', 'KB', 'MB', 'GB']
  let i = 0
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++ }
  return `${i === 0 || n >= 100 ? Math.round(n) : n.toFixed(1)} ${u[i]}`
}

const PASSWORD = 'This file is password-protected. Remove the password in Word or your PDF viewer, then try again.'
const corrupted = (kind) => new ConverterError('corrupted', `This file does not look like a valid ${kind} document. It may be damaged or have the wrong extension.`)
const starts = (head, sig) => sig.every((b, i) => head[i] === b)
const latin1 = async (blob) => new TextDecoder('latin1').decode(await blob.arrayBuffer())

// Checks what can be checked in the browser. The server repeats every check; never rely on this alone.
export async function validateFile(file, modeId) {
  const mode = MODES[modeId]
  const ext = extOf(file.name)
  if (!mode.accept.includes(ext)) {
    const found = ext ? ext.slice(1).toUpperCase() : 'no extension'
    throw new ConverterError('unsupported', `This converter accepts ${mode.accept.map((e) => e.slice(1).toUpperCase()).join(' or ')} files. "${file.name}" is ${found === 'no extension' ? 'a file with no extension' : `a ${found} file`}.`)
  }
  if (file.size === 0) throw new ConverterError('empty', 'This file is empty.')
  if (file.size > MAX_MB * 1048576) throw new ConverterError('too_large', `This file is ${formatSize(file.size)}. The limit is ${MAX_MB} MB.`)

  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer())
  if (ext === '.pdf') {
    if (!starts(head, [0x25, 0x50, 0x44, 0x46, 0x2d])) throw corrupted('PDF')
    const parts = await Promise.all([latin1(file.slice(0, 4096)), latin1(file.slice(Math.max(0, file.size - 4096)))])
    if (parts.some((t) => /\/Encrypt\b/.test(t))) throw new ConverterError('password_protected', PASSWORD)
    return
  }
  const ole = starts(head, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
  const zip = starts(head, [0x50, 0x4b, 0x03, 0x04])
  const rtf = starts(head, [0x7b, 0x5c, 0x72, 0x74, 0x66])
  if (!ole && !zip && !rtf) throw corrupted('Word')
  // A password-protected .docx is stored as an old-style container holding an "EncryptedPackage" stream.
  if (ole && ext === '.docx') {
    const text = new TextDecoder('utf-16le').decode(await file.arrayBuffer())
    if (text.includes('EncryptedPackage')) throw new ConverterError('password_protected', PASSWORD)
  }
}
