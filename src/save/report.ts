// What a printed or written report of a project says. The PDF and the Word file are both made from this.
import { start } from '../extras/say'
import { realBuild } from '../extras/realBuild'
import type { Project, WireColor } from '../model/types'

export interface Image { jpeg: Uint8Array; /** In pixels */ width: number; height: number }
export interface Report {
  title: string; made: Date; picture: Image | null
  parts: { count: number; name: string; detail: string }[]
  /** `n` is also written on the wire in the picture */
  wires: { title: string; list: { n: number; from: string; to: string; color: WireColor }[] }[]
  code: { name: string; lines: string[] }[]
}
export const SAYS = {
  by: 'Made with Banao', picture: 'The number on each wire is its number in the list of wires.', noPicture: 'The picture of the circuit could not be drawn.',
  noParts: 'There are no parts yet.', noWires: 'There are no wires yet.', noCode: 'There is no code yet.',
}
/** The same colours as the wires on the screen */
export const WIRE: Record<WireColor, string> = { black: '2B3040', red: 'BA3627', orange: 'E57800', yellow: 'FBDC79', green: '21886E', blue: '7FACFE', violet: '8865A0', white: 'FFFFFF' }
export const longDate = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
/** Without control characters and halves of characters: Word refuses a file that has them. Tabs stay. */
export const clean = (s: string) => s.replace(/[\u0000-\u0008\u000A-\u001F\u007F-\u009F\uFEFF\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '')

export function buildReport(p: Project, made: Date, picture: Image | null): Report {
  const b = realBuild(p), color = new Map(p.wires.map(w => [w.id, w.color]))
  return {
    title: clean(b.title).replace(/\t/g, ' '), made, picture,
    parts: b.needs.map(n => ({ count: n.count, name: clean(n.name), detail: clean(n.detail ?? '') })),
    wires: b.joints.map(g => ({ title: g.title, list: g.list.map(j => ({ n: j.n, from: clean(start(p, j.from)), to: clean(start(p, j.to)), color: color.get(j.id)! })) })),
    code: p.code.filter(f => f.text.trim()).map(f => ({ name: clean(f.name), lines: f.text.replace(/\s+$/, '').split(/\r\n|\r|\n/).map(clean) })),
  }
}
