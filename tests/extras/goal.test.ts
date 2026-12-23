import { afterEach, describe, expect, it } from 'vitest'
import { emptyProject } from '../../src/model/types'
import * as store from '../../src/app/store'
import { LONGEST, setGoal } from '../../src/extras/Goal'

afterEach(() => { store.readOnly.value = null; store.openProject(emptyProject()) })
const goal = () => store.project.value.meta.goal

describe('the written goal of an exercise', () => {
  it('is one line of a sensible length, and undo takes it away again', () => {
    setGoal('  Make the LED\n blink  faster. '); expect(goal()).toBe('Make the LED blink faster.')
    store.undo(); expect(goal()).toBeUndefined()
    setGoal('x'.repeat(LONGEST + 50)); expect(goal()).toHaveLength(LONGEST)
  })
  it('is gone from the file when it is emptied', () => { setGoal('Do this'); setGoal('  '); expect('goal' in store.project.value.meta).toBe(false) })
  it('cannot be changed in a file that may only be looked at', () => { setGoal('Do this'); store.readOnly.value = 'newer'; setGoal('Something else'); expect(goal()).toBe('Do this') })
})
