// Server mode: set VITE_API_URL (Laravel). Without it, the in-browser model is used.
const API = import.meta.env.VITE_API_URL
export const usingServer = Boolean(API)

export async function removeBg(file, onProgress) {
  if (API) {
    onProgress({ stage: 'Uploading and processing on the server', percent: null })
    const body = new FormData()
    body.append('image', file)
    let res
    try {
      res = await fetch(`${API}/api/background-removal`, { method: 'POST', body, headers: { Accept: 'application/json' } })
    } catch {
      throw new Error('Cannot reach the server. Check that the backend is running.')
    }
    if (!res.ok) {
      let msg = 'The server could not process this image.'
      try { msg = (await res.json()).message || msg } catch { /* keep default */ }
      throw new Error(msg)
    }
    return res.blob()
  }
  const { removeBackground } = await import('@imgly/background-removal')
  return removeBackground(file, {
    output: { format: 'image/png' },
    progress: (key, cur, tot) =>
      onProgress({
        stage: key.startsWith('fetch') ? 'Downloading AI model (first use only)' : 'Removing background',
        percent: tot ? Math.round((cur / tot) * 100) : null,
      }),
  })
}

// Paints the cutout over a background at the cutout's full size. format: 'png' | 'jpg'
export async function composite(cutout, bg, format = 'png') {
  if (bg.type === 'transparent' && format === 'png') return cutout
  const bmp = await createImageBitmap(cutout)
  const c = document.createElement('canvas')
  c.width = bmp.width
  c.height = bmp.height
  const ctx = c.getContext('2d')
  if (bg.type === 'image' && bg.image) {
    const s = Math.max(c.width / bg.image.naturalWidth, c.height / bg.image.naturalHeight)
    const w = bg.image.naturalWidth * s, h = bg.image.naturalHeight * s
    ctx.drawImage(bg.image, (c.width - w) / 2, (c.height - h) / 2, w, h)
  } else {
    ctx.fillStyle = bg.type === 'color' ? bg.color : '#ffffff' // JPG cannot be transparent
    ctx.fillRect(0, 0, c.width, c.height)
  }
  ctx.drawImage(bmp, 0, 0)
  bmp.close?.()
  const mime = format === 'jpg' ? 'image/jpeg' : 'image/png'
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Export failed.'))), mime, 0.95))
}