// Who may open the organiser page. Banao has no server, so it cannot ask anybody: it carries a fingerprint of every code
// that was given out (tools/codes.ts makes them) and compares. The codes themselves are nowhere in Banao.
// This keeps the page for invited people. It is no safe: the source is open, so a programmer could walk around it.
import { signal } from '@preact/signals'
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

/** After a right code the page stays open for ten hours: one long workshop day */
export const HOURS = 10
export interface Session { print: string; ends: number }
export const running = (s: Session | null, now = Date.now(), list?: Entry[]) => !!s && s.ends > now && s.ends <= now + HOURS * 3_600_000 && look(s.print, list) === 'yes'

// In the tab's own storage. It stays through a reload, and when the browser opens its old tabs again after it was closed.
// A new tab asks for the code, so students on the same computer do not get in.
const KEY = 'banao.organiser.session'
function kept(): Session | null { try { const s = JSON.parse(sessionStorage.getItem(KEY) ?? 'null'); return s && typeof s.print === 'string' && typeof s.ends === 'number' ? s : null } catch { return null } }
let session = kept()
export const allowed = signal(running(session))
export const endsAt = () => session?.ends ?? 0
export function lock() { session = null; allowed.value = false; try { sessionStorage.removeItem(KEY) } catch { /* nothing was kept */ } }
/** Looks at the clock itself, because a sleeping computer stops timers */
export function watchSession(): () => void {
  const check = () => { if (allowed.peek() && !running(session)) lock() }, timer = setInterval(check, 20_000)
  check(); document.addEventListener('visibilitychange', check)
  return () => { clearInterval(timer); document.removeEventListener('visibilitychange', check) }
}
export async function enter(code: string): Promise<Answer> {
  const clean = tidy(code); if (clean.length !== LENGTH) return 'no'
  const print = await fingerprint(clean), answer = look(print)
  if (answer === 'yes') { session = { print, ends: Date.now() + HOURS * 3_600_000 }; try { sessionStorage.setItem(KEY, JSON.stringify(session)) } catch { /* only until the page closes */ } allowed.value = true }
  return answer
}
