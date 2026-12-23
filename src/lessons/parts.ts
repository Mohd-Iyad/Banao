// The parts that lessons use. Their 3D models come with the first visit; the others come after the page works, or when they are used.
import type { Project } from '../model/types'
import type { Lesson } from './types'

/** Part types in the starting circuit, the tasks, the broken circuits, the answers and on the card */
export function lessonParts(lessons: Lesson[]): Set<string> {
  const out = new Set<string>(), all = (p?: Project) => p?.parts.forEach(x => out.add(x.type))
  for (const l of lessons) {
    all(l.start); l.shows.forEach(t => out.add(t))
    for (const s of l.steps) {
      if (s.kind === 'build') s.tasks.forEach(t => { if (t.part) out.add(t.part.type) })
      if (s.kind === 'fix') all(s.broken.project)
      if (s.kind === 'fix' || s.kind === 'challenge') all(s.answer.project)
    }
  }
  return out
}
