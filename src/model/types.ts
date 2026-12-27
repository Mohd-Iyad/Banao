// The circuit as plain data. Nothing else is the source of truth.
// Position unit everywhere: 1 = one breadboard hole spacing (2.54 mm). Drawings use 10 SVG units per hole.

export type Pt = [number, number]
/** "<part id>:<pin id>", for example "uno:13" or "bb1:a5" */
export type Ref = string
export type Rot = 0 | 90 | 180 | 270
export type PropValue = number | string | boolean
export type WireColor = 'black' | 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'violet' | 'white'

export interface Part {
  id: string
  type: string
  /** Where the part's anchor is. Left out while the part is plugged in: then `leads` decide. */
  at?: Pt
  rot?: Rot
  /** Pin id -> breadboard hole, for every leg that is plugged in */
  leads?: Record<string, Ref>
  props?: Record<string, PropValue>
}
export interface Wire { id: string; from: Ref; to: Ref; color: WireColor; bends: Pt[] }
export interface CodeFile { name: string; text: string; /** The id of the board that it runs on. Left out for the first board. */ board?: string; /** The program in the other language, C++ or Python, kept for changing back */ other?: string }
export interface Project {
  format: 'banao'
  formatVersion: 1
  meta: { title: string; author: string; notes: string; goal?: string }
  parts: Part[]
  wires: Wire[]
  code: CodeFile[]
  view: { mode: '2d' | '3d'; center: Pt; zoom: number }
  /** The blocks that made the code, as text that src/blocks reads. Left out when the code was typed. */
  blocks?: string
}

export const LIMITS = { bytes: 2_000_000, parts: 200, wires: 1000, files: 20 } as const

export const emptyProject = (title = 'Untitled project'): Project => ({
  format: 'banao', formatVersion: 1, meta: { title, author: '', notes: '' }, parts: [], wires: [],
  code: [{ name: 'sketch.ino', text: 'void setup() {\n\n}\n\nvoid loop() {\n\n}\n' }],
  view: { mode: '2d', center: [15, 25], zoom: 1 },
})

export const ref = (part: string, pin: string): Ref => `${part}:${pin}`
export const splitRef = (r: Ref): [part: string, pin: string] => { const i = r.indexOf(':'); return [r.slice(0, i), r.slice(i + 1)] }
export const partOf = (p: Project, id: string): Part | undefined => p.parts.find(x => x.id === id)
