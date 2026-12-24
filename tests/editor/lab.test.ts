// The switch of the Digital lab: when it is on, what turning it off deletes, and that Undo cannot bring it back
import { beforeEach, expect, test, vi } from 'vitest'
import { canRedo, canUndo, edit, openProject, project, screen, setCode, undo } from '../../src/app/store'
import { clearLab, digitalOf, labOn, labWanted } from '../../src/editor/lab'
import { PARTS } from '../../src/parts'
import { DIGITAL_GROUPS, isDigital } from '../../src/parts/def'
import { fromFile, toFile } from '../../src/save/file'
import { circuit } from '../sim/kit'

const mixed = () => ({ ...circuit({ s: 'supply', f: 'hc74', n: 'hc00', r: ['resistor', { ohms: 1000 }], l: 'led' }, ['s:+ - f:VCC', 's:- - f:GND', 's:+ - n:VCC', 'f:1Q - r:1', 'r:2 - l:A', 'l:K - s:-']) })
beforeEach(() => { screen.value = 'bench'; labWanted.value = false; openProject(circuit({ s: 'supply', n: 'hc00' }, ['s:+ - n:VCC'])) })

test('the lab is off at first, and a circuit with a digital part turns it on by itself', () => {
  expect(labOn.value).toBe(false); labWanted.value = true; expect(labOn.value).toBe(true); labWanted.value = false
  openProject(mixed()); expect(labOn.value).toBe(true)
})
test('lessons never have the lab', () => { labWanted.value = true; screen.value = 'lesson'; expect(labOn.value).toBe(false) })
test('turning it off takes only digital parts and their wires, and Undo and Redo are empty', () => {
  openProject(mixed()); setCode('void setup(){}'); expect(canUndo.value).toBe(true); expect(digitalOf(project.value)).toMatchObject({ wires: 3 })
  clearLab(); expect(project.value.parts.map(p => p.id).sort()).toEqual(['l', 'n', 'r', 's']); expect(project.value.wires).toHaveLength(3); expect(project.value.code[0].text).toBe('void setup(){}')
  expect([canUndo.value, canRedo.value, labOn.value]).toEqual([false, false, false]); undo(); expect(digitalOf(project.value).parts).toEqual([])
  edit(p => ({ ...p, wires: [] })); expect(canUndo.value).toBe(true)
})
test('turning it off after an undone change cannot be redone either', () => { edit(() => mixed()); undo(); clearLab(); expect(labOn.value).toBe(false); edit(() => mixed()); clearLab(); expect(canRedo.value).toBe(false) })
test('files keep digital parts', () => { const r = fromFile(toFile(mixed())); expect(r.ok && digitalOf(r.project).parts).toHaveLength(1) })
test('the chips from before stay outside the lab', () => { for (const t of ['hc00', 'hc04', 'hc08', 'hc32', 'hc86', 'hc595', 'timer555', 'pcf8574', 'ledbar', 'breadboard63']) expect(isDigital(PARTS[t]), t).toBe(false) })
test('every digital group has a part, and the parts can be found', async () => {
  vi.stubGlobal('document', { baseURI: 'http://localhost/', addEventListener() {} }); vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} })); const { searchParts } = await import('../../src/editor/PartsDrawer')
  const all = Object.values(PARTS).filter(isDigital); for (const g of DIGITAL_GROUPS) expect(all.some(d => d.group === g), g).toBe(true)
  for (const [say, type] of [['flip-flop', 'hc74'], ['74hc161', 'hc161'], ['4017', 'cd4017'], ['adder', 'hc283'], ['nor', 'hc02'], ['4511', 'cd4511']]) expect(searchParts(all, say).slice(0, 2).map(d => d.type), say).toContain(type)
})
