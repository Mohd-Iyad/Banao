import { afterEach, expect, test, vi } from 'vitest'
import { run, project, selected } from '../../src/app/store'
import { panels } from '../../src/editor/Beside'
import { EXAMPLES } from '../../src/extras/examples'
import { stays, withControls, working } from '../../src/instruments/panel'

// The page is not there in these tests, only its address
vi.hoisted(() => { Object.assign(globalThis, { document: { baseURI: 'http://localhost/', addEventListener() {} } }) })
const open = (id: string) => EXAMPLES.find(e => e.id === id)!.project
afterEach(() => { run.value = 'stopped'; selected.value = [] })

test('it opens on Run, not before, and does not blink while the code is made ready again', () => {
  expect([stays(false, 'compiling'), stays(false, 'running'), stays(true, 'compiling'), stays(true, 'stopped')]).toEqual([false, true, true, false])
  run.value = 'compiling'; expect(working.value).toBe(false); run.value = 'running'; expect(working.value).toBe(true)
  run.value = 'compiling'; expect(working.value).toBe(true); run.value = 'stopped'; expect(working.value).toBe(false)
})
test('it lists everything that can be turned, pressed or switched', () => {
  expect(withControls(open('room-monitor')).map(x => x.type).sort()).toEqual(['dht11', 'ldr'])
  expect(withControls(open('relay-lamp')).map(x => x.type)).toContain('button'); expect(withControls(open('servo-knob')).map(x => x.type)).toEqual(['potentiometer'])
  expect(withControls(open('blink'))).toEqual([])
})
test('nothing floats over the circuit while it runs. Stopped, one chosen part still has its sliders beside it.', () => {
  project.value = open('room-monitor'); const id = withControls(project.value)[0].id
  expect(panels()).toEqual([]); selected.value = [id]; expect(panels().map(x => x.part.id)).toEqual([id])
  run.value = 'running'; expect(panels()).toEqual([]); run.value = 'compiling'; expect(panels()).toEqual([])
})
