import { describe, expect, it } from 'vitest'
import { boardsOf, changeBoard, keepBoard } from '../../src/editor/oneBoard'
import { LESSONS } from '../../src/lessons/data'
import { circuit } from '../sim/kit'

describe('two boards', () => {
  const wires = ['uno:13 - led:A', 'uno:GND.1 - led:K']
  it('keeps the chosen board and takes the other one away', () => { const { project, lost } = keepBoard(circuit({ uno: 'uno', led: 'led', esp: 'esp32' }, wires), 'uno'); expect(boardsOf(project).map(b => b.id)).toEqual(['uno']); expect([project.wires.length, lost]).toEqual([2, 0]) })
  it('moves the wires to the same pins of a board of the same family', () => { const { project, lost } = keepBoard(circuit({ uno: 'uno', led: 'led', mega: 'mega' }, wires), 'mega'); expect(project.wires[0].from).toBe('mega:13'); expect(lost).toBe(0) })
  it('says how many wires go when the pins mean something else', () => { const { project, lost } = keepBoard(circuit({ uno: 'uno', led: 'led', esp: 'esp32' }, wires), 'esp'); expect(boardsOf(project).map(b => b.id)).toEqual(['esp']); expect([project.wires.length, lost]).toEqual([0, 2]) })
  it('leaves the pin alone when the new board already uses it', () => { const { project, lost } = keepBoard(circuit({ uno: 'uno', led: 'led', mega: 'mega', r: 'resistor' }, [...wires, 'mega:13 - r:1']), 'mega'); expect(project.wires.filter(w => w.from === 'mega:13' || w.to === 'mega:13')).toHaveLength(1); expect(lost).toBe(1) })
  it('puts a new board in the place of the old one, for every pair of boards', () => {
    for (const from of ['uno', 'nano', 'mega', 'esp32', 'esp8266']) for (const to of ['uno', 'nano', 'mega', 'esp32', 'esp8266']) if (from !== to) {
      const start = changeBoard(LESSONS[0].start, from)?.project ?? LESSONS[0].start, made = changeBoard(start, to); expect(made, `${from} to ${to}`).not.toBeNull(); expect(boardsOf(made!.project).map(b => b.type)).toEqual([to])
    }
    const mega = changeBoard(LESSONS[0].start, 'mega')!; expect(mega.lost).toBe(0); expect(mega.project.wires).toHaveLength(LESSONS[0].start.wires.length)
  })
})
