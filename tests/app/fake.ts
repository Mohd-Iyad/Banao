import type { Lesson } from '../../src/lessons/types'
import { emptyProject, type Project } from '../../src/model/types'

export const CODE = `const int LED = 13;

void setup() {
  pinMode(LED, OUTPUT);
}

void loop() {
  digitalWrite(LED, HIGH);
  delay(1000);
  digitalWrite(LED, LOW);
  delay(1000);
}
`
const base = emptyProject('Fake')
const start: Project = { ...base, code: [{ name: 'sketch.ino', text: CODE }],
  parts: [{ id: 'uno', type: 'uno', at: [0, 0] }, { id: 'bb1', type: 'breadboard', at: [0, 28] },
    { id: 'r1', type: 'resistor', leads: { 1: 'bb1:c5', 2: 'bb1:c10' }, props: { ohms: 220 } }, { id: 'led1', type: 'led', leads: { A: 'bb1:d10', K: 'bb1:d11' } }],
  wires: [{ id: 'w1', from: 'uno:GND.1', to: 'bb1:a11', color: 'black', bends: [] }] }
const hints = [{ say: 'Look at the red wire.', point: { at: { wire: 'w2' }, say: 'This wire' } }, { say: 'Which pin does **line 1** name?', point: { at: { line: 'LED =' }, say: 'Look here' } }, { say: 'The wire belongs on pin 13.', point: { at: { ref: 'uno:13' }, say: 'Pin 13' } }] as const

/** One tiny lesson with all eight kinds of step */
export const FAKE: Lesson = {
  id: 'fake', kind: 'lesson', n: 1, title: 'First light', about: 'Make an LED turn on and blink', shows: ['led', 'resistor'], teaches: [], start,
  steps: [
    { kind: 'predict', ask: 'What will the LED do?', choices: ['Blink', 'Stay on', 'Stay off'], answer: 0, why: 'The code turns pin 13 on, waits, and turns it off.', look: [{ at: { part: 'led1' }, say: 'LED' }] },
    { kind: 'build', intro: 'One wire is missing.', tasks: [
      { say: 'Connect **pin 13** on the board to **hole a5**.', need: { joined: ['uno:13', 'bb1:a5'] }, from: { at: { ref: 'uno:13' }, say: 'Click here' }, to: { at: { ref: 'bb1:a5' }, say: 'Click here' }, wire: ['uno:13', 'bb1:a5'] },
      { say: 'Connect **pin 12** on the board to **hole j20**.', need: { joined: ['uno:12', 'bb1:j20'] }, from: { at: { ref: 'uno:12' }, say: 'Click here' }, to: { at: { ref: 'bb1:j20' }, say: 'Click here' }, wire: ['uno:12', 'bb1:j20'] }] },
    { kind: 'run', say: 'Click **Run**. It is the blue button above the code.', then: 'Watch the LED.', until: { blinks: 'led1', atLeast: 1 }, point: { at: { part: 'led1' }, say: 'Watch the LED' }, pass: 'The LED blinks.' },
    { kind: 'measure', say: 'Look at the voltage at pin 13. Wait until it goes above 4 V.', until: { ref: 'uno:13', above: 4 }, point: { at: { ref: 'uno:13' }, say: 'Pin 13' }, also: { el: 'volts' }, pass: 'Pin 13 gives 5 V when it is on.' },
    { kind: 'read', parts: [
      { at: { line: 'LED =' }, label: 'A name', say: ['The first line gives pin 13 a **name**.', '`int` means a whole number.'] },
      { at: { line: 'LED, HIGH', to: 'delay' }, label: 'On, then wait', say: ['`digitalWrite` turns the pin on.'] }],
      quiz: { ask: 'What does `delay(1000)` do?', choices: ['Waits 1 second', 'Waits 1000 seconds'], answer: 0, right: 'Yes! 1000 thousandths make 1 second.', wrong: 'Not quite. The number is in thousandths of a second.', point: { at: { line: 'delay' }, say: 'Look at this line' } } },
    { kind: 'fix', broken: { project: { ...start, wires: [...start.wires, { id: 'w2', from: 'uno:12', to: 'bb1:a5', color: 'red', bends: [] }] } }, say: 'We changed one thing. The LED no longer blinks. Find out why.',
      checks: [{ wait: 1 }, { expect: { blinks: 'led1', atLeast: 1 }, else: 'The LED still does not blink.' }], hints: [...hints], pass: 'Fixed. The code uses pin 13, so the wire belongs there.', answer: {} },
    { kind: 'change', edits: [
      { say: 'Make the LED blink faster. On the first `delay` line, change `1000` to `200`. Then click **Run**.', point: { at: { line: 'delay' }, say: 'Change the number here' }, checks: [{ wait: 1 }], pass: 'You changed what the board does!', answer: CODE.replace('1000', '200') },
      { say: 'Change the second `delay` too.', example: 'digitalWrite(LED, HIGH);\ndelay(50);', point: { at: { line: 'LOW', to: 'delay' }, say: 'Change this one' }, checks: [{ wait: 1 }], pass: 'Now it blinks very fast.', answer: CODE.replaceAll('1000', '200') }] },
    { kind: 'challenge', pieces: [], say: 'Make the LED blink **two times**, then wait one second.', checks: [{ wait: 3 }], hints: [...hints], pass: 'You did it! Two quick blinks, then a rest.', answer: { code: CODE } }],
}
