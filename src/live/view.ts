// What an organiser wants to know about each student, worked out from what the student's page sent
import type { Student } from '../../server/classes'

export type State = 'help' | 'stuck' | 'away' | 'done' | 'working' | 'choosing'
/** Longer than this on one step: probably stuck. No word for this long: the page is closed or the internet is gone. */
export const STUCK = 5 * 60, AWAY = 150
export interface Row extends Student { state: State; minutes: number; ticks: number }
const RANK: State[] = ['help', 'stuck', 'working', 'choosing', 'away', 'done']
export function rows(students: Student[], ids: string[], now: number): Row[] {
  return students.map(s => {
    const quiet = Math.max(0, (now - s.seen) / 1000), ticks = ids.filter(i => s.done.includes(i)).length, stay = s.stay + Math.min(quiet, AWAY)
    const state: State = ticks === ids.length ? 'done' : quiet > AWAY ? 'away' : s.help ? 'help' : !s.lesson || s.done.includes(s.lesson) ? 'choosing' : stay >= STUCK ? 'stuck' : 'working'
    return { ...s, state, minutes: Math.floor((state === 'away' ? quiet : stay) / 60), ticks }
  }).sort((a, b) => RANK.indexOf(a.state) - RANK.indexOf(b.state) || (a.state === 'help' || a.state === 'stuck' ? b.minutes - a.minutes : 0) || a.name.localeCompare(b.name))
}
