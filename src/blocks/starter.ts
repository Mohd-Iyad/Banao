// What an empty table of blocks starts with, and the first program to try
import type { BoardType } from '../compiler/boards'
import type { Workspace } from './clean'
import { fresh, type Saved } from './defs'
import { lightPin } from './pins'

const START = { type: 'start', id: 'start', x: 20, y: 20, deletable: false as const }, FOREVER = { type: 'forever', id: 'forever', x: 20, y: 104, deletable: false as const }
export const emptyBlocks = (): Workspace => ({ blocks: { languageVersion: 0, blocks: [{ ...START }, { ...FOREVER }] } })

const row = (all: Saved[]): Saved => all.reduceRight((next, b) => ({ ...b, next: { block: next } }))
export function blink(board: BoardType): Workspace {
  const light = (id: string, STATE: string) => ({ ...fresh('pin_set', board, { fields: { PIN: lightPin(board), STATE } }), id }), wait = (id: string) => ({ ...fresh('wait_s', board), id })
  return { blocks: { languageVersion: 0, blocks: [{ ...START }, { ...FOREVER, next: { block: row([light('on', 'HIGH'), wait('wait1'), light('off', 'LOW'), wait('wait2')]) } }] } }
}
