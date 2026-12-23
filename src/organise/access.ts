// Who may open the organiser page. Where Banao has its server, the server looks at the code: live classes cannot be opened without it.
// Without the server the page compares by itself. That keeps it for invited people, but a programmer could walk around it.
import { signal } from '@preact/signals'
import { ask } from '../live/ask'
import { type Answer, type Entry, fingerprint, LENGTH, look, tidy } from './codes'
export * from './codes'

/** After a right code the page stays open for ten hours: one long workshop day */
export const HOURS = 10
export interface Session { print: string; ends: number; /** From the server. Without it there are no live classes. */ token?: string }
export const running = (s: Session | null, now = Date.now(), list?: Entry[]) => !!s && s.ends > now && s.ends <= now + HOURS * 3_600_000 && look(s.print, list) === 'yes'

// In the tab's own storage. It stays through a reload, and when the browser opens its old tabs again after it was closed.
// A new tab asks for the code, so students on the same computer do not get in.
const KEY = 'banao.organiser.session'
function kept(): Session | null { try { const s = JSON.parse(sessionStorage.getItem(KEY) ?? 'null'); return s && typeof s.print === 'string' && typeof s.ends === 'number' ? s : null } catch { return null } }
let session = kept()
export const allowed = signal(running(session))
export const endsAt = () => session?.ends ?? 0
export const token = () => session?.token
export function lock() { session = null; allowed.value = false; try { sessionStorage.removeItem(KEY) } catch { /* nothing was kept */ } }
/** Looks at the clock itself, because a sleeping computer stops timers */
export function watchSession(): () => void {
  const check = () => { if (allowed.peek() && !running(session)) lock() }, timer = setInterval(check, 20_000)
  check(); document.addEventListener('visibilitychange', check)
  return () => { clearInterval(timer); document.removeEventListener('visibilitychange', check) }
}
export async function enter(code: string): Promise<Answer | 'wait'> {
  const clean = tidy(code); if (clean.length !== LENGTH) return 'no'
  const [print, said] = await Promise.all([fingerprint(clean), ask('enter', { code: clean })])
  if (!said.ok && (said.error === 'no' || said.error === 'over' || said.error === 'wait')) return said.error
  const answer = look(print)
  if (answer === 'yes') { session = { print, ends: Date.now() + HOURS * 3_600_000, ...(said.ok && { token: said.token }) }; try { sessionStorage.setItem(KEY, JSON.stringify(session)) } catch { /* only until the page closes */ } allowed.value = true }
  return answer
}
