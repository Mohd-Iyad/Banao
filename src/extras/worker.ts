// Runs hidden copies of a circuit, away from the page
import type { Program } from '../compiler/types'
import type { Project } from '../model/types'
import { type Phase, record, type Recording } from './behaviour'

export interface Ask { id: number; project: Project; program: Program | null; phases: Phase[]; seed: number }
export type Answer = { id: number; recording: Recording } | { id: number; failed: true }

addEventListener('message', (e: MessageEvent<Ask>) => {
  const { id, project, program, phases, seed } = e.data
  let a: Answer; try { a = { id, recording: record(project, program, phases, seed) } } catch { a = { id, failed: true } }
  postMessage(a)
})
