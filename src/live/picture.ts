import { MOST_PICTURE } from '../../server/classes'

/** Makes a picture small enough for the class server. Null if the browser cannot read it. */
export async function shrink(file: Blob, most = MOST_PICTURE): Promise<string | null> {
  let pic: ImageBitmap; try { pic = await createImageBitmap(file) } catch { return null }
  try {
    for (const wide of [1800, 1500, 1200, 900]) {
      const k = Math.min(1, wide / Math.max(pic.width, pic.height)), c = document.createElement('canvas'), g = c.getContext('2d')
      c.width = Math.max(1, Math.round(pic.width * k)); c.height = Math.max(1, Math.round(pic.height * k)); if (!g) return null
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(pic, 0, 0, c.width, c.height)
      for (const q of [.88, .75, .6]) { const src = c.toDataURL('image/jpeg', q); if (src.length <= most) return src }
    }
    return null
  } finally { pic.close() }
}
