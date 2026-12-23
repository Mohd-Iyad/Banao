// Makes the PDF or Word file of a project in the browser. Loaded only when someone asks for one.
import { h, render } from 'preact'
import { Drawing } from '../extras/Drawing'
import { realBuild } from '../extras/realBuild'
import type { Project } from '../model/types'
import type { Pen, Style } from './pdf'
import { buildReport, clean, type Image } from './report'

function canvas(width: number, height: number) {
  const c = Object.assign(document.createElement('canvas'), { width, height }), g = c.getContext('2d')!
  g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, width, height); return { c, g }
}
function jpeg(c: HTMLCanvasElement): Image {
  const url = c.toDataURL('image/jpeg', 0.9); if (!url.startsWith('data:image/jpeg')) throw new Error('This browser cannot make the picture')
  return { jpeg: Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), x => x.charCodeAt(0)), width: c.width, height: c.height }
}

/** The drawing from the "Build it for real" page, sharp enough for paper. The numbers on the wires are those of the list. */
async function circuit(p: Project): Promise<Image | null> {
  if (!p.parts.length) return null
  const box = document.createElement('div'), numbers = new Map(realBuild(p).joints.flatMap(g => g.list).map(j => [j.id, j.n]))
  try {
    render(h(Drawing, { project: p, numbers }), box)
    const svg = box.querySelector('svg')!, [, , w, d] = svg.getAttribute('viewBox')!.split(' ').map(Number), k = Math.min(2400 / w, 2000 / d, 6), wide = Math.max(1, Math.round(w * k)), high = Math.max(1, Math.round(d * k))
    svg.setAttribute('width', String(wide)); svg.setAttribute('height', String(high)); svg.setAttribute('font-family', 'Segoe UI, Arial, sans-serif')
    // A picture on its own does not know the colours of the page
    const page = getComputedStyle(document.documentElement), text = clean(new XMLSerializer().serializeToString(svg)).replace(/var\((--[\w-]+)\)/g, (_, name: string) => page.getPropertyValue(name).trim() || '#141A2C')
    const url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' })), img = new Image(wide, high)
    try {
      await new Promise((good, bad) => { img.onload = good; img.onerror = () => bad(new Error('The drawing could not be read')); img.src = url })
      const { c, g } = canvas(wide, high); g.drawImage(img, 0, 0, wide, high); return jpeg(c)
    } finally { URL.revokeObjectURL(url) }
  } catch (e) { console.error(e); return null } finally { render(null, box) }
}

const SHARP = 4, RTL = /^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u
const ruler = document.createElement('canvas').getContext('2d')!
const font = (s: Style) => `${s.bold ? '700 ' : ''}${s.size * SHARP}px ${s.mono ? '"Courier New", Courier, monospace' : 'Arial, Helvetica, sans-serif'}`
/** Draws the lines that the fonts of a PDF do not have letters for */
const pen: Pen = {
  width(text, s) { ruler.font = font(s); return ruler.measureText(text).width / SHARP },
  draw(text, s) {
    ruler.font = font(s); const m = ruler.measureText(text), up = Math.ceil(m.actualBoundingBoxAscent) + 2, w = Math.min(8000, Math.max(1, Math.ceil(m.width) + 4)), d = up + Math.max(0, Math.ceil(m.actualBoundingBoxDescent)) + 2
    const { c, g } = canvas(w, d); g.font = font(s); g.fillStyle = '#141A2C'; g.direction = !s.mono && RTL.test(text) ? 'rtl' : 'ltr'; g.textAlign = 'left'; g.fillText(text, 0, up)
    return { ...jpeg(c), w: w / SHARP, h: d / SHARP, up: up / SHARP }
  },
}

/** `drawn` is false if the circuit has parts but its picture did not work */
export async function makePaper(p: Project, kind: 'pdf' | 'docx'): Promise<{ bytes: Uint8Array<ArrayBuffer>; drawn: boolean }> {
  const write = kind === 'pdf' ? import('./pdf').then(m => (r: ReturnType<typeof buildReport>) => m.makePdf(r, pen)) : import('./docx').then(m => m.makeDocx)
  const [make, picture] = await Promise.all([write, circuit(p)])
  return { bytes: make(buildReport(p, new Date(), picture)), drawn: !!picture || !p.parts.length }
}
