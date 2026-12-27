// What MicroPython says when a program stops with a mistake, in plain words
import type { CodeProblem } from '../compiler/types'

const LIBRARY = ' Banao has the modules of MicroPython, and also ssd1306, i2c_lcd, hcsr04, tm1637 and bme280.'
const PLACE: [string, string] = ['does not start at the right place.', 'Lines that belong together start at the same place. After a line that ends with : the next line goes 4 spaces to the right.']
const WORDS: [RegExp, (m: RegExpExecArray, line: string, before: string) => [title: string, help: string]][] = [
  [/^NameError: name '(.+)' isn't defined/, ([, n]) => [`does not know the name ${n}.`, NEEDS[n] ? `Write this at the top of your code: ${NEEDS[n]}` : 'Is it spelled the same way everywhere? Capital letters matter. A name must get its value before it is used.']],
  [/^IndentationError|^SyntaxError: unindent/, () => PLACE],
  [/^SyntaxError: invalid syntax for integer|^ValueError: invalid syntax for (?:integer|number)/, () => ['has a number that cannot be read.', 'A number has only digits, and a point if it is not whole.']],
  [/^SyntaxError/, (_, line, before) => /:\s*(#.*)?$/.test(before) && line.search(/\S/) <= before.search(/\S/) ? PLACE : /^\s*(if|elif|else|for|while|def|class|try|except|finally|with)\b/.test(line) && !/:\s*(#.*)?$/.test(line) ? ['needs a : at the end.', 'Lines with if, else, for, while and def end with a colon.'] : /\{|\}|;\s*$|^\s*(void|int)\b|&&|\|\|/.test(line) ? ['is not written in Python.', 'It looks like C++. Python has no { } and no ; and it says "and" and "or" in place of && and ||.'] : ['cannot be understood.', 'Look for a missing bracket, quote mark or comma, here or on the line before.']],
  [/^ImportError: no module named '(.+)'/, ([, n]) => [`asks for ${n}, which is not on the board.`, `Check the spelling.${LIBRARY}`]],
  [/^ImportError: (?:can't import name|cannot import name) '?(\w+)/, ([, n]) => [`cannot get ${n}.`, 'The module does not have this name. Check the spelling. Capital letters matter.']],
  [/^AttributeError: '(.+)' object has no attribute '(.+)'/, ([, o, n]) => [`uses .${n}, and ${o === 'module' ? 'the module' : `a ${o}`} does not have that.`, 'Check the spelling of the word after the point. Capital letters matter.']],
  [/^TypeError: function takes (\d+) positional arguments? but (\d+) (?:was|were) given/, ([, a, b]) => [`gives ${b} values, and the function takes ${a}.`, 'Count the values between the brackets. In a class, "self" counts as one.']],
  [/^TypeError: unsupported types? for (.+?): '(.+)', '(.+)'/, ([, , a, b]) => [`mixes two kinds of value: ${a} and ${b}.`, 'str(x) makes text from a number. int(x) makes a number from text.']],
  [/^TypeError: can't convert '?(\w+)'? object to (\w+)/, ([, a, b]) => [`has a value of the wrong kind: ${a}, where ${b} is needed.`, 'str(x) makes text from a number. int(x) makes a number from text.']],
  [/^ZeroDivisionError/, () => ['divides by 0.', 'Nobody can do that. Ask with if first.']],
  [/^IndexError/, () => ['asks for a place that the list does not have.', 'The first place is 0. A list of 3 things has the places 0, 1 and 2.']],
  [/^KeyError/, () => ['asks for a name that is not in the dictionary.', 'Check the spelling of the name between [ and ].']],
  [/^MemoryError/, () => ['needs more memory than the board has.', 'Make lists and pictures smaller.']],
  [/^OSError: \[Errno 19\] ENODEV|^OSError: ENODEV/, () => ['talks to a part on I2C that does not answer.', 'Check SDA, SCL, power and GND. i2c.scan() shows which addresses answer.']],
  [/^OSError: \[Errno 116\] ETIMEDOUT/, () => ['waited too long for an answer.', 'Check the wires of the sensor, and its power and GND.']],
  [/^OSError: \[Errno 2\] ENOENT/, () => ['wants to open a file that is not there.', 'Check the name of the file. A file that is written first is there afterwards.']],
  [/^ValueError: invalid pin/, () => ['uses a pin that the board does not have.', 'Look at the numbers on the board. On the ESP32, pins 34 to 39 can only listen.']],
  [/^ValueError: pin can only be input/, () => ['uses a pin that can only listen as an output.', 'Pins 34 to 39 of the ESP32 can only listen. Choose another pin.']],
]
/** Names that a program must import first */
const NEEDS: Record<string, string> = Object.fromEntries([...['Pin', 'PWM', 'ADC', 'I2C', 'SoftI2C', 'SPI', 'SoftSPI', 'UART', 'Timer', 'DAC', 'TouchPad'].map(n => [n, `from machine import ${n}`]), ...['sleep', 'sleep_ms', 'sleep_us', 'ticks_ms', 'ticks_us', 'ticks_diff'].map(n => [n, `from time import ${n}`]), ...['machine', 'time', 'network', 'dht', 'neopixel', 'random', 'math', 'json', 'requests', 'onewire', 'ds18x20', 'ssd1306'].map(n => [n, `import ${n}`]), ['randint', 'from random import randint'], ['NeoPixel', 'from neopixel import NeoPixel']])

/** The mistake that the program stopped with, if it is the last thing in this text. `code`: the program. */
export function readTrace(text: string, code: string): CodeProblem | null {
  const at = text.lastIndexOf('Traceback (most recent call last):'); if (at < 0) return null
  const rows = text.slice(at).replace(/\r/g, '').split('\n'), end = rows.findIndex((r, i) => i > 0 && r !== '' && !r.startsWith(' ')); if (end < 0 || end === rows.length - 1) return null
  const places = rows.slice(1, end).map(r => /^ {2}File "main\.py", line (\d+)/.exec(r)).filter(x => x !== null), said = rows[end], line = places.length ? +places.at(-1)![1] : 0
  if (!line || /^KeyboardInterrupt/.test(said)) return null
  const all = code.split('\n'), own = all[line - 1] ?? '', before = all.slice(0, line - 1).findLast(r => /^\s*[^\s#]/.test(r)) ?? '', raw = rows.slice(0, end + 1).join('\n')
  for (const [is, say] of WORDS) { const m = is.exec(said); if (m) { const [title, help] = say(m, own, before); return { line, title: `Line ${line} ${title}`, help, raw } } }
  return { line, title: `The program stopped at line ${line}.`, help: 'Read what Python says about it.', raw }
}
