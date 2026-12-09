import { FaceDetector, FilesetResolver } from '@mediapipe/tasks-vision'

const API = import.meta.env.VITE_API_URL
export const hasBackend = Boolean(API)
const S = 1024 // working square size

/* ---------- face detection (runs in the browser) ---------- */
let detectorPromise
function getDetector() {
  detectorPromise ??= (async () => {
    const files = await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm')
    return FaceDetector.createFromOptions(files, {
      baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite' },
      runningMode: 'IMAGE',
    })
  })().catch((e) => { detectorPromise = undefined; throw e })
  return detectorPromise
}

export async function detectFace(img) {
  const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight))
  const c = document.createElement('canvas')
  c.width = Math.round(img.naturalWidth * k)
  c.height = Math.round(img.naturalHeight * k)
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
  let det
  try { det = (await getDetector()).detect(c).detections } catch { throw new Error('Face detection could not load. Check your internet connection and try again.') }
  if (!det.length) throw new Error('No face found. Use a clear, front-facing photo.')
  const b = det.map((d) => d.boundingBox).sort((a, z) => z.width * z.height - a.width * a.height)[0]
  return { x: b.originX / k, y: b.originY / k, w: b.width / k, h: b.height / k, multiple: det.length > 1 }
}

const toBlob = (c, type = 'image/png', q) =>
  new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Image export failed.'))), type, q))

/* ---------- prepare the square the AI will edit ---------- */
export async function prepareInput(img, face) {
  const side = face.w * 3.4
  const sx = face.x + face.w / 2 - side / 2
  const sy = face.y - side * 0.2
  const k = S / side
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = S
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#d9d9d9' // area outside the photo: the AI fills in shoulders here
  ctx.fillRect(0, 0, S, S)
  ctx.drawImage(img, -sx * k, -sy * k, img.naturalWidth * k, img.naturalHeight * k)
  const f = { x: (face.x - sx) * k, y: (face.y - sy) * k, w: face.w * k, h: face.h * k }
  const cutY = Math.round(f.y + f.h * 1.12) // everything above stays untouched
  const mask = document.createElement('canvas')
  mask.width = mask.height = S
  const m = mask.getContext('2d')
  m.fillStyle = '#000'
  m.fillRect(0, 0, S, cutY) // opaque = protected; transparent = AI may edit
  return { canvas, face: f, cutY, imageBlob: await toBlob(canvas), maskBlob: await toBlob(mask) }
}

/* ---------- Laravel -> AI image editing ---------- */
export async function requestClothing(prep, style) {
  if (!API) throw new Error('The backend is not configured. Set VITE_API_URL (see the setup notes).')
  const body = new FormData()
  body.append('image', new File([prep.imageBlob], 'photo.png', { type: 'image/png' }))
  body.append('mask', new File([prep.maskBlob], 'mask.png', { type: 'image/png' }))
  body.append('style', style)
  let res
  try { res = await fetch(`${API}/api/photo-editor/clothing`, { method: 'POST', body, headers: { Accept: 'application/json' } }) }
  catch { throw new Error('Cannot reach the server. Check that the backend is running.') }
  if (!res.ok) {
    let msg = 'The AI service could not edit this photo.'
    try { msg = (await res.json()).message || msg } catch { /* default */ }
    throw new Error(msg)
  }
  return res.blob()
}

// Paste the original head back over the AI result so the face cannot change.
export async function restoreFace(prep, aiBlob) {
  const ai = await createImageBitmap(aiBlob)
  const c = document.createElement('canvas')
  c.width = c.height = S
  const ctx = c.getContext('2d')
  ctx.drawImage(ai, 0, 0, S, S)
  const top = document.createElement('canvas')
  top.width = top.height = S
  const t = top.getContext('2d')
  t.drawImage(prep.canvas, 0, 0)
  t.globalCompositeOperation = 'destination-in'
  const g = t.createLinearGradient(0, prep.cutY - 16, 0, prep.cutY + 16)
  g.addColorStop(0, 'rgba(0,0,0,1)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  t.fillStyle = g
  t.fillRect(0, 0, S, S)
  ctx.drawImage(top, 0, 0)
  return toBlob(c)
}

/* ---------- sizes, crop and render ---------- */
const MM = 25.4
export const PRESETS = {
  '2x2': { label: '2×2 inch', w: 2, h: 2 },
  '1x1': { label: '1×1 inch', w: 1, h: 1 },
  passport: { label: 'Passport (35×45 mm)', w: 35 / MM, h: 45 / MM },
}
export const toInches = (v, unit) => (unit === 'mm' ? v / MM : unit === 'cm' ? v / 10 / MM : v)

// Crop window (in the 1024 working space) that puts the head at a standard ID-photo size.
export function cropFor(face, aspect, fit = 1) {
  const ch = face.h * 2.25 * fit
  const cw = ch * aspect
  return { x: face.x + face.w / 2 - cw / 2, y: face.y - 0.55 * face.h * fit, w: cw, h: ch }
}

export function renderPhoto(source, crop, { width, height, bg, brightness = 100, contrast = 100, filter = true }) {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  const ctx = c.getContext('2d')
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, width, height) }
  if (filter) ctx.filter = `brightness(${brightness}%) contrast(${contrast}%)`
  ctx.drawImage(source, crop.x, crop.y, crop.w, crop.h, 0, 0, width, height)
  return c
}

export const SHEETS = { '4r': { label: '4×6 in', w: 4, h: 6 }, a4: { label: 'A4', w: 8.27, h: 11.69 }, letter: { label: 'Letter', w: 8.5, h: 11 } }

// Tiles the photo on a sheet (best orientation) with thin cut guides.
export function buildSheet(photo, wIn, hIn, sheetKey, dpi) {
  const sh = SHEETS[sheetKey], margin = 0.1, gap = 0.04
  const fit = (W, H) => ({
    cols: Math.floor((W - 2 * margin + gap) / (wIn + gap)),
    rows: Math.floor((H - 2 * margin + gap) / (hIn + gap)),
  })
  const a = fit(sh.w, sh.h), b = fit(sh.h, sh.w)
  const land = b.cols * b.rows > a.cols * a.rows
  const [W, H] = land ? [sh.h, sh.w] : [sh.w, sh.h]
  const { cols, rows } = land ? b : a
  if (cols < 1 || rows < 1) throw new Error('The photo is too large for this paper size.')
  const c = document.createElement('canvas')
  c.width = Math.round(W * dpi)
  c.height = Math.round(H * dpi)
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, c.width, c.height)
  const gw = cols * wIn + (cols - 1) * gap, gh = rows * hIn + (rows - 1) * gap
  const ox = (W - gw) / 2, oy = (H - gh) / 2
  ctx.strokeStyle = '#b5b5b5'
  ctx.lineWidth = 1
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
    const x = Math.round((ox + q * (wIn + gap)) * dpi), y = Math.round((oy + r * (hIn + gap)) * dpi)
    const w = Math.round(wIn * dpi), h = Math.round(hIn * dpi)
    ctx.drawImage(photo, x, y, w, h)
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1)
  }
  return { canvas: c, count: cols * rows }
}

export { toBlob }
