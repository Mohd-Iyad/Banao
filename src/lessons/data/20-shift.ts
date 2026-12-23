import type { Lesson } from '../types'
import { LIGHTS, LIGHT_WIRES } from './eight-lights'
import { add, at, dark, h, hints, lit, project, see, swap, u, vary, wait, withTasks } from './helpers'

const CODE = `const int DATA = 11;
const int CLOCK = 13;
const int LATCH = 10;

void setup() {
  pinMode(DATA, OUTPUT);
  pinMode(CLOCK, OUTPUT);
  pinMode(LATCH, OUTPUT);
}

void loop() {
  digitalWrite(LATCH, LOW);
  shiftOut(DATA, CLOCK, MSBFIRST, 0b11110000);
  digitalWrite(LATCH, HIGH);
  delay(500);

  digitalWrite(LATCH, LOW);
  shiftOut(DATA, CLOCK, MSBFIRST, 0b00001111);
  digitalWrite(LATCH, HIGH);
  delay(500);
}
`
const start = project('Eight LEDs, three pins', CODE, LIGHTS, LIGHT_WIRES)
const tasks = [
  add('Connect the wire for the pattern: **pin 11** to hole **j3**, the leg **SER**.', u('11'), h('j3'), 'Click pin 11 here'),
  add('Connect the wire that counts the steps: **pin 13** to hole **j6**, the leg **SRCLK**.', u('13'), h('j6'), 'Click pin 13 here'),
  add('Connect the wire that says "show it now": **pin 10** to hole **j5**, the leg **RCLK**.', u('10'), h('j5'), 'Click pin 10 here'),
]
const done = withTasks(start, tasks)

const every = swap(swap(CODE, '0b11110000', '0b10101010'), '0b00001111', '0b01010101')
const spi = swap(swap(swap(swap(every, 'const int DATA', '#include <SPI.h>\n\nconst int DATA'), '  pinMode(LATCH, OUTPUT);\n', '  pinMode(LATCH, OUTPUT);\n  SPI.begin();\n'),
  'shiftOut(DATA, CLOCK, MSBFIRST, 0b10101010)', 'SPI.transfer(0b11001100)'), 'shiftOut(DATA, CLOCK, MSBFIRST, 0b01010101)', 'SPI.transfer(0b00110011)')
const count = swap(swap(spi, 'const int LATCH = 10;\n', 'const int LATCH = 10;\nbyte number = 0;\n'), spi.slice(spi.indexOf('void loop')),
  'void loop() {\n  digitalWrite(LATCH, LOW);\n  SPI.transfer(number);\n  digitalWrite(LATCH, HIGH);\n  delay(200);\n  number = number + 1;\n}\n')
/** The LEDs show this pattern now, left to right */
const pattern = (p: string, otherwise: string) => [...p].map((c, i) => see(c === '1' ? lit(`led${i + 1}`) : dark(`led${i + 1}`), otherwise))

export const shift: Lesson = {
  id: 'shift-register', kind: 'lesson', n: 20, title: 'Eight LEDs, three pins', about: 'A chip that gives you more pins', shows: ['hc595', 'led'],
  teaches: ['shiftOut', 'MSBFIRST', 'SPI', 'transfer', 'byte'],
  start,
  steps: [
    {
      kind: 'predict',
      ask: 'Here are 8 LEDs, and each one must go on and off by itself. The board gives only **3 pins** to a small chip. Can that work?',
      choices: ['No, 8 LEDs need 8 pins', 'Yes, the chip gets the 8 answers one after the other', 'Yes, but all LEDs are always the same'], answer: 1,
      why: 'The chip is a **shift register**. It takes 8 small answers, on or off, one by one. Then it shows all 8 at once. Let us build it.',
      look: [at('The chip', { part: 'chip1' }), at('The first LED', { part: 'led1' }), at('The last LED', { part: 'led8' })],
    },
    { kind: 'build', intro: 'The chip has its power, and each of its 8 outputs has an LED. Only the 3 wires from the board are missing.', tasks },
    {
      kind: 'run',
      say: 'Click **Run**.', then: 'Watch the 8 LEDs. Which ones are on together?',
      until: { all: [{ blinks: 'led1', atLeast: 2 }, { blinks: 'led8', atLeast: 2 }] },
      point: at('Watch the LEDs', { part: 'led4' }),
      pass: 'Four LEDs on the left, then four on the right. And you used only 3 pins.',
    },
    {
      kind: 'measure',
      say: 'Hold the pointer on hole **a7**. It is joined to **QH**, the last output of the chip. The voltage goes up and down. Which LED is on when it is high? Watch for a while.',
      until: { all: [{ ref: h('a7'), above: 4 }, { blinks: 'led1', atLeast: 10 }] },
      point: at('Hold the pointer here', { ref: h('a7') }), also: { el: 'volts' },
      pass: 'The first LED on the left follows this leg. The chip gives almost 5 volts, like a pin of the board.',
    },
    {
      kind: 'read',
      parts: [
        { at: { line: 'DATA =', to: 'LATCH =' }, label: 'Three wires', say: ['**DATA** carries the answers, on or off. **CLOCK** says: here is the next one. **LATCH** says: now show them all.'] },
        { at: { line: 'LATCH, LOW' }, label: 'Get ready', say: ['The LEDs keep the old pattern while the new one goes into the chip.'] },
        { at: { line: '0b11110000' }, label: 'Sends 8 answers', say: ['`0b` starts a number that is written only with 1 and 0. Here 1 means on, and 0 means off. The digits stand like the LEDs.', 'Eight such digits together are called a `byte`.', '`shiftOut` sends these 8 digits, one by one. `MSBFIRST` means that the digit on the left goes first.'] },
        { at: { line: 'LATCH, HIGH' }, label: 'Show it', say: ['When this pin goes from `LOW` to `HIGH`, the chip shows the new pattern on its 8 outputs.'] },
      ],
      quiz: {
        ask: 'Only the LED on the far right must be on. Which number do you send?', choices: ['`0b10000000`', '`0b00000001`', '`0b11111111`'], answer: 1,
        right: 'Yes! The digits stand in the same order as the LEDs.', wrong: 'Not quite. The digits stand like the LEDs, and each 1 is an LED that is on.',
        point: at('Look at the digits', { line: '0b11110000' }),
      },
    },
    {
      kind: 'fix',
      broken: { project: vary(done, { wire: ['w5', h('tn6'), h('j7')] }) },
      say: 'We changed one thing. Now all 8 LEDs stay off. Find out why, and put it right.',
      checks: [wait(0.25), ...pattern('11110000', 'The four LEDs on the left did not go on.'), wait(0.5), ...pattern('00001111', 'The four LEDs on the right did not go on.')],
      hints: hints(
        { say: 'The code is the same, and the 3 wires from the board are right. Look at the short wires above the chip.', point: at('The short wires go to these legs', { part: 'chip1' }) },
        { say: 'The leg **SRCLR** empties the chip when it is `LOW`. It must rest at 5 volts. Where does its wire go?', point: at('Follow this wire', { wire: 'w5' }) },
        { say: 'This wire goes to the **-** row, so the chip is emptied all the time. Move its end one hole up, to the **+** row.', point: at('This end of the wire', { ref: h('tn6') }) },
      ),
      pass: 'Fixed. A small line over the name of a leg, or the letters CLR, often tells you that LOW does something.',
      answer: { project: done },
    },
    {
      kind: 'change',
      edits: [
        {
          say: 'Make every second LED light up. Write `0b10101010` in place of `0b11110000`, and `0b01010101` in place of `0b00001111`. Then click **Run**.',
          point: at('Change the digits here', { line: '0b11110000' }),
          checks: [wait(0.25), ...pattern('10101010', 'The first pattern was not on, off, on, off.'), wait(0.5), ...pattern('01010101', 'The second pattern was not off, on, off, on.')],
          pass: 'You can draw any pattern with 1 and 0.',
          answer: every,
        },
        {
          say: 'Pins 11 and 13 have a fast helper, **SPI**. Many parts, such as memory cards, talk with it. Type `#include <SPI.h>` at the top, and `SPI.begin();` at the end of `setup`. Then `SPI.transfer` sends 8 digits. Put these two lines in place of the two `shiftOut` lines, and click **Run**.',
          example: 'SPI.transfer(0b11001100);\nSPI.transfer(0b00110011);',
          point: at('Change this line first', { line: '0b10101010' }),
          checks: [wait(0.25), ...pattern('11001100', 'The first pattern was not two on, two off.'), wait(0.5), ...pattern('00110011', 'The second pattern was not two off, two on.')],
          pass: 'SPI knows its pins, so you give it only the digits.',
          answer: spi,
        },
      ],
    },
    {
      kind: 'challenge',
      say: 'Your turn. Let the LEDs **count**. Send the number 0, then 1, then 2, and so on. Wait `200` after each number. The LEDs then show how a computer counts, with only 1 and 0.',
      pieces: [
        { code: 'byte number = 0;', does: 'A box for a small number. A `byte` has room for 0 to 255, and that is 8 digits.' },
        { code: 'SPI.transfer(number);', does: 'Sends the number in the box. The chip gets it as 8 digits.' },
        { code: 'number = number + 1;', does: 'Makes the number one bigger. After 255 it starts at 0 again.' },
        { code: 'delay(200);', does: 'Waits a fifth of a second.' },
      ],
      where: 'The new box goes at the top, above `setup`. In `loop`, you need only one pattern now, so take the second one away.',
      checks: [
        wait(4), see({ blinks: 'led8', atLeast: 1 }, 'The LED on the far right did not blink.'), see({ blinks: 'led8', atLeast: 8 }, 'The LED on the far right should change with every number.'),
        see({ blinks: 'led8', atMost: 12 }, 'The LEDs count too fast. Wait 200 after each number.'),
        see({ blinks: 'led7', atLeast: 4 }, 'The second LED from the right should go on after every second number.'), see({ blinks: 'led7', atMost: 6 }, 'The second LED from the right should go on after every second number.'),
        see({ blinks: 'led6', atLeast: 2 }, 'The third LED from the right did not go on as it should.'), see({ blinks: 'led6', atMost: 3 }, 'The third LED from the right went on too often.'),
        see({ blinks: 'led1', atMost: 0 }, 'The LED on the far left was on, but the number was still small.'),
      ],
      hints: hints(
        { say: 'You need a box for the number. Make it at the top, and start with 0.', point: at('Make the box under this line', { line: 'LATCH =' }) },
        { say: 'Send the box in place of the digits. The two lines with `LATCH` stay around it.', point: at('Send the box here', { line: '0b11001100' }) },
        { say: 'In `loop`, keep the first four lines. Write `SPI.transfer(number);` and `delay(200);`. Then make the number bigger with `number = number + 1;`.', point: at('Take these lines away', { line: '0b00110011' }) },
      ),
      pass: 'You did it! With 8 digits, a computer can count to 255.',
      answer: { code: count },
    },
  ],
}
