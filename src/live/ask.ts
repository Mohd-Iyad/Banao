// Talks to the small server of live classes (server/api.ts). Everything else in Banao works without it.
import type { Beat, Claim, Given, LivePlan, Paper, Student } from '../../server/classes'

export interface Klass { id: string; plan: LivePlan; ends: number }
interface Answers {
  enter: { token: string; ends: number }; look: { plan: LivePlan; v: number; /** The class is over, its lessons are still there */ ended?: boolean }; join: { me: string; v: number; plan?: LivePlan }; beat: { v: number; plan?: LivePlan; cert?: string }; claim: { cert?: string }; show: Given
  classes: { classes: Klass[] }; create: Klass & { v: number }; watch: { now: number; plan: LivePlan; v: number; ends: number; students: Student[]; hold: boolean; own: boolean; claims: Record<string, Claim> }; give: { claim: Claim }; sheet: { claim: Claim }; hold: { hold: boolean }; paper: object; mypaper: { paper: Paper | null }; change: { plan: LivePlan; v: number; ends: number }; remove: object; end: object
}
/** `off`: this copy of Banao has no server, or it cannot be reached */
export type Said<T> = { ok: true } & T | { ok: false; error: string }
export async function ask<K extends keyof Answers>(what: K, more: Record<string, unknown> | (Partial<Beat> & Record<string, unknown>) = {}): Promise<Said<Answers[K]>> {
  try {
    const r = await fetch('/api/banao', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...more, do: what }), signal: AbortSignal.timeout(what === 'paper' || what === 'sheet' || what === 'create' || what === 'change' ? 40_000 : 12_000) })
    if (!r.headers.get('content-type')?.includes('json')) return { ok: false, error: 'off' }
    const body = await r.json(); return r.ok ? { ...body, ok: true } : { ok: false, error: String(body.error) }
  } catch { return { ok: false, error: 'off' } }
}
/** What went wrong, for the person at the screen */
export const why = (error: string): string => ({
  off: 'The class server cannot be reached. Check the internet connection and try again.', busy: 'The class server is busy. Try again in a moment.', wait: 'Too many tries. Wait ten minutes and try again.',
  gone: 'There is no class with this code. Check the code with your teacher.', ended: 'This class has ended. You can still do all of its lessons here, by yourself.', plain: 'This class has no certificates.', code: 'A class code has 6 letters and numbers, for example K7P4QM.', full: 'This class is full. Tell your teacher.', name: 'Type your first name.', many: 'You have too many open classes. End one first.',
  email: 'This email address is not complete. Check it, or leave it empty.', phone: 'Start the number with + and the country code, for example +91 98765 43210. Or leave it empty.', notyet: 'Not every lesson has a tick yet.',
  nocert: 'This certificate cannot be found. Check that the link is complete. A link works for 60 days.', picture: 'This picture cannot be used. Choose another one.',
  closed: 'Your ten hours are over. Enter your code again.', plan: 'Choose at least one lesson.', circuit: 'One of your own circuits did not arrive. Remove it, add it again, and try once more.', long: 'This is too big to send. Take one of your own circuits away and try again.', removed: 'Your teacher took you out of this class. You can go on with the lessons by yourself.',
}[error] ?? 'That did not work. Try again.')
