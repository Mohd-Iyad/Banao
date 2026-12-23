// Talks to the small server of live classes (server/api.ts). Everything else in Banao works without it.
import type { Beat, LivePlan, Student } from '../../server/classes'

export interface Klass { id: string; plan: LivePlan; ends: number }
interface Answers {
  enter: { token: string; ends: number }; look: { plan: LivePlan; v: number }; join: { me: string; v: number; plan?: LivePlan }; beat: { v: number; plan?: LivePlan }
  classes: { classes: Klass[] }; create: Klass & { v: number }; watch: { now: number; plan: LivePlan; v: number; ends: number; students: Student[] }; change: { plan: LivePlan; v: number; ends: number }; remove: object; end: object
}
/** `off`: this copy of Banao has no server, or it cannot be reached */
export type Said<T> = { ok: true } & T | { ok: false; error: string }
export async function ask<K extends keyof Answers>(what: K, more: Record<string, unknown> | (Partial<Beat> & Record<string, unknown>) = {}): Promise<Said<Answers[K]>> {
  try {
    const r = await fetch('/api/banao', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...more, do: what }), signal: AbortSignal.timeout(12_000) })
    if (!r.headers.get('content-type')?.includes('json')) return { ok: false, error: 'off' }
    const body = await r.json(); return r.ok ? { ...body, ok: true } : { ok: false, error: String(body.error) }
  } catch { return { ok: false, error: 'off' } }
}
/** What went wrong, for the person at the screen */
export const why = (error: string): string => ({
  off: 'The class server cannot be reached. Check the internet connection and try again.', busy: 'The class server is busy. Try again in a moment.', wait: 'Too many tries. Wait ten minutes and try again.',
  gone: 'This class has ended, or the link is not complete. Ask your teacher for the link again.', full: 'This class is full. Tell your teacher.', name: 'Type your first name.', many: 'You have too many open classes. End one first.',
  closed: 'Your ten hours are over. Enter your code again.', plan: 'Choose at least one lesson.', removed: 'Your teacher took you out of this class. You can go on with the lessons by yourself.',
}[error] ?? 'That did not work. Try again.')
