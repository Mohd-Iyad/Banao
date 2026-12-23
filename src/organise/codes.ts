// Organiser codes. Banao carries a fingerprint of every code that was given out (tools/codes.ts makes them) and compares.
// The codes themselves are nowhere in Banao. The page uses this, and the server of live classes too.
import codes from './codes.json' with { type: 'json' }

export interface Entry { /** Fingerprint */ print: string; /** Last day it works, 2027-01-30. Without it, always. */ until?: string }
/** No letters or numbers that look alike: no 0 O, 1 I L, U V */
export const LETTERS = '23456789ABCDEFGHJKMNPQRSTWXYZ', LENGTH = 10
/** Small letters, spaces and dashes do not matter */
export const tidy = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '')
export const pretty = (code: string) => `${code.slice(0, 5)}-${code.slice(5)}`

/** Slow on purpose, so that nobody can try millions of codes against the list */
export async function fingerprint(code: string): Promise<string> {
  const text = new TextEncoder(), key = await crypto.subtle.importKey('raw', text.encode(tidy(code)), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: text.encode('banao organiser'), iterations: 300_000 }, key, 160)
  return [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, '0')).join('')
}

const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export type Answer = 'yes' | 'no' | 'over'
export function look(print: string, list: Entry[] = codes, today = day(new Date())): Answer {
  const e = list.find(x => x.print === print); return !e ? 'no' : e.until && e.until < today ? 'over' : 'yes'
}
