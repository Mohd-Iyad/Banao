// Programs compiled ahead of time, stored in public/programs/<key>.json
import type { Program } from './types.ts'
export interface ReadyFile { name: string; bytes: string; lines: Program['lines']; flashUsed: number; ramUsed: number }

export const pack = (name: string, p: Program): ReadyFile => ({ name, bytes: btoa(Array.from(p.bytes, b => String.fromCharCode(b)).join('')), lines: p.lines, flashUsed: p.flashUsed, ramUsed: p.ramUsed })
export const unpack = (f: ReadyFile): Program => ({ bytes: Uint8Array.from(atob(f.bytes), c => c.charCodeAt(0)), lines: f.lines, flashUsed: f.flashUsed, ramUsed: f.ramUsed })
