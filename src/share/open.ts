// Opens what a link carries. It goes through the same checks as a file, never runs by itself, and the work on the screen is kept first.
import { lessons, plan } from '../lessons/state'
import { goLessons, goPlace, who } from '../app/place'
import { PAGES } from '../app/SiteNav'
import { openText, tell } from '../save/actions'
import { why } from '../live/ask'
import { leave, openClass } from '../live/student'
import { readHash, unpack, withOwn } from './link'

const CUT = 'This link does not work. Part of it may be missing. Ask for the link again, and copy all of it.'
export async function openLink(): Promise<void> {
  const to = [...PAGES.map(p => p[0]), 'credits' as const].find(p => location.hash === `#${p}`) // from the page of a certificate
  if (to) { history.replaceState(history.state, '', location.pathname + location.search); return goPlace(to) }
  const shared = readHash(location.hash, lessons.peek().map(l => l.id)); if (!shared) return
  // Out of the address, so that a reload brings back this person's own changes and not the first version
  history.replaceState(history.state, '', location.pathname + location.search)
  const at = { x: innerWidth / 2, y: 90 }
  if (shared.kind === 'plan') {
    if (!shared.plan.ids.length) return tell(CUT, at)
    let p: typeof shared.plan; try { p = await withOwn(shared.plan, shared.own) } catch { return tell(CUT, at) }
    leave(); plan.value = p; who.value = 'workshop'; return goLessons()
  }
  if (shared.kind === 'class') {
    const error = await openClass(shared.id); if (error) return tell(why(error), at)
    who.value = 'workshop'; return goLessons()
  }
  let text: string
  try { text = await unpack(shared.packed) } catch { return tell(CUT, at) }
  if (await openText(text, at)) who.value = 'advanced'
}
/** Also when a link is pasted into a page that is already open */
export function watchLinks() { void openLink(); addEventListener('hashchange', () => void openLink()) }
