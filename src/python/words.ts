// Help for the words students meet in Python on an ESP32
import type { Word } from '../code/words'
const w = (word: string, short: string, help: string, example?: string): Word => ({ word, short, help, example })

export const PY_WORDS: Word[] = [
  w('import', 'get a module', 'Gets a module, so the program can use what is in it.', 'import time'),
  w('from', 'get one thing from a module', 'Gets only the named things from a module.', 'from machine import Pin'),
  w('while', 'repeat as long as', 'Repeats the lines below it as long as something is true. while True repeats for ever.', 'while True:'),
  w('for', 'repeat for each', 'Repeats the lines below it, one time for each thing in a list or a range.', 'for i in range(5):'),
  w('range', 'numbers in a row', 'Counts from 0 up to the number, without the number itself.', 'for i in range(5):'),
  w('print', 'write to the Serial monitor', 'Writes text and numbers to the Serial monitor.', 'print("Hello", 42)'),
  w('input', 'ask for text', 'Writes a question and waits until somebody sends an answer. The answer is text.', 'name = input("Name? ")'),
  w('True', 'yes, or on', 'True means yes. For a pin it means on.', 'led.value(True)'),
  w('False', 'no, or off', 'False means no. For a pin it means off.', 'led.value(False)'),
  w('def', 'make a function', 'Gives a name to some lines, so they can be used again.', 'def blink(times):'),
  w('return', 'give back an answer', 'Ends a function and gives back a value.', 'return a + b'),
  w('global', 'use the outside variable', 'In a function: this name means the variable outside, so it can be changed.', 'global count'),
  w('try', 'be ready for a mistake', 'Tries the lines below it. If one of them fails, the program goes on at except.', 'try:'),
  w('except', 'what to do after a mistake', 'These lines run only if something under try failed.', 'except OSError:'),
  w('elif', 'or else, if', 'Asks another question when the one before it was not true.', 'elif t > 20:'),
  w('str', 'make text', 'Makes text from a number.', 'str(42)'),
  w('int', 'make a whole number', 'Makes a whole number from text or from a number with a point.', 'int("42")'),
  w('float', 'make a number with a point', 'Makes a number that can have a point.', 'float("3.5")'),
  w('len', 'how many', 'Tells how many things are in a list, or how many letters in a text.', 'len(names)'),
  w('machine', 'the module for the board', 'The module with the pins and everything else that is on the board.', 'from machine import Pin'),
  w('time', 'the module for time', 'The module for waiting and for measuring time.', 'import time'),
  w('Pin', 'use a pin', 'Makes a pin ready to use. Pin.OUT sends power, Pin.IN listens.', 'led = Pin(2, Pin.OUT)'),
  w('Pin.OUT', 'the pin sends power', 'For a pin that turns something on, such as an LED.', 'led = Pin(2, Pin.OUT)'),
  w('Pin.IN', 'the pin listens', 'For a pin that reads something, such as a button.', 'button = Pin(4, Pin.IN, Pin.PULL_UP)'),
  w('Pin.PULL_UP', 'keep a free pin on', 'A weak resistor in the chip holds the pin at 1 until a button joins it to GND.', 'button = Pin(4, Pin.IN, Pin.PULL_UP)'),
  w('Pin.PULL_DOWN', 'keep a free pin off', 'A weak resistor in the chip holds the pin at 0 until a button joins it to 3V3.', 'button = Pin(4, Pin.IN, Pin.PULL_DOWN)'),
  w('Pin.on', 'turn the pin on', 'Turns the pin on: 3.3 volts.', 'led.on()'),
  w('Pin.off', 'turn the pin off', 'Turns the pin off: 0 volts.', 'led.off()'),
  w('Pin.value', 'read or set the pin', 'With nothing between the brackets it reads the pin, 0 or 1. With a number it sets the pin.', 'if button.value() == 0:'),
  w('Pin.irq', 'run a function when the pin changes', 'Runs a function each time the pin changes, whatever the program is doing.', 'button.irq(pressed, Pin.IRQ_FALLING)'),
  w('PWM', 'a fast pulse on a pin', 'Turns a pin on and off very fast, to dim an LED, turn a servo or play a tone.', 'led = PWM(Pin(2), freq=1000)'),
  w('PWM.duty_u16', 'how strong, 0 to 65535', 'Sets which part of the time the pin is on, from 0 to 65535.', 'led.duty_u16(32768)'),
  w('PWM.freq', 'how fast', 'Sets how many times in a second the pin goes on and off.', 'buzzer.freq(440)'),
  w('PWM.deinit', 'stop the pulse', 'Stops the pulse on the pin.', 'buzzer.deinit()'),
  w('ADC', 'measure a voltage', 'Makes a pin ready to measure a voltage. With ADC.ATTN_11DB it measures up to 3.3 volts.', 'pot = ADC(Pin(34), atten=ADC.ATTN_11DB)'),
  w('ADC.read', 'measure, 0 to 4095', 'Measures the pin and gives a number from 0 to 4095.', 'x = pot.read()'),
  w('ADC.read_u16', 'measure, 0 to 65535', 'Measures the pin and gives a number from 0 to 65535, as on every board with MicroPython.', 'x = pot.read_u16()'),
  w('ADC.read_uv', 'measure, in microvolts', 'Measures the pin. The answer divided by 1000000 is in volts.', 'v = pot.read_uv() / 1000000'),
  w('ADC.atten', 'choose the range', 'Chooses how much voltage the pin can measure. ADC.ATTN_11DB is for the whole 3.3 volts.', 'pot.atten(ADC.ATTN_11DB)'),
  w('I2C', 'talk over two wires', 'Talks to screens and sensors over two wires, SDA and SCL.', 'i2c = I2C(0, scl=Pin(22), sda=Pin(21))'),
  w('I2C.scan', 'who is there?', 'Gives a list with the addresses of all parts on the two wires.', 'print(i2c.scan())'),
  w('sleep', 'wait, in seconds', 'Waits for so many seconds. It can have a point: 0.5 is half a second.', 'sleep(0.5)'),
  w('sleep_ms', 'wait, in milliseconds', 'Waits, and 1000 means one second.', 'sleep_ms(500)'),
  w('sleep_us', 'wait a very tiny time', 'Waits for millionths of a second.', 'sleep_us(10)'),
  w('ticks_ms', 'time since the start', 'Tells how many milliseconds have passed. Compare two of them with ticks_diff.', 'start = ticks_ms()'),
  w('ticks_us', 'time in tiny steps', 'Tells how many millionths of a second have passed. Compare two of them with ticks_diff.', 'start = ticks_us()'),
  w('ticks_diff', 'time between two moments', 'Tells how much time lies between two answers of ticks_ms. The later one comes first.', 'if ticks_diff(ticks_ms(), start) > 1000:'),
  w('Timer', 'do something again and again', 'Runs a function after some time, or again and again, while the program goes on.', 'Timer(0).init(period=1000, callback=tick)'),
  w('time_pulse_us', 'how long is the pulse?', 'Measures how long a pin stays on, in millionths of a second. The sound sensor HC-SR04 needs it.', 't = time_pulse_us(echo, 1)'),
  w('NeoPixel', 'lights in many colours', 'Controls a row of colour lights with one pin. write() sends the colours.', 'np = NeoPixel(Pin(5), 8)'),
  w('randint', 'a number by chance', 'Gives a whole number by chance, from the first to the last one.', 'randint(1, 6)'),
  w('network', 'the module for Wi-Fi', 'The module for Wi-Fi.', 'import network'),
]
const TABLE = new Map(PY_WORDS.map(x => [x.word, x]))
/** time.sleep is the word sleep. Pin.OUT is a word of its own. */
export const findPyWord = (name: string) => TABLE.get(name) ?? (/^(time|machine|random|neopixel)\./.test(name) ? TABLE.get(name.slice(name.indexOf('.') + 1)) : undefined)
const KINDS = ['Pin', 'PWM', 'ADC', 'I2C']

/** The names that a program makes: led = Pin(2, Pin.OUT) gives led, of the kind Pin */
export function ownPyNames(text: string): { name: string; type: string; line: number; kind: 'variable' | 'function' }[] {
  const found = new Map<string, ReturnType<typeof ownPyNames>[number]>()
  text.split('\n').forEach((row, i) => {
    const made = /^\s*([A-Za-z_]\w*)\s*=\s*(?!=)(?:machine\.)?(?:Soft)?(\w*)/.exec(row), f = /^\s*def\s+([A-Za-z_]\w*)/.exec(row), each = /^\s*for\s+([A-Za-z_]\w*)\s+in\b/.exec(row), name = made?.[1] ?? f?.[1] ?? each?.[1]
    if (name && !found.has(name) && !TABLE.has(name)) found.set(name, { name, type: made?.[2] ?? '', line: i + 1, kind: f ? 'function' : 'variable' })
  })
  return [...found.values()]
}
/** Quotes and remarks as empty places, so that nothing in them counts as code */
export const blankPy = (text: string) => text.replace(/#[^\n]*|"""[^]*?(?:"""|$)|'''[^]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?/g, s => s.replace(/[^\n]/g, ' '))

export function suggestPy(typed: string, text: string, most = 6): { label: string; about: string }[] {
  const own = ownPyNames(blankPy(text)), dot = typed.indexOf('.'); if (typed.length < (dot > 0 ? 2 : 3)) return []
  const all = dot > 0 ? (() => {
    const head = typed.slice(0, dot), kind = own.find(o => o.name === head)?.type ?? ''
    if (KINDS.includes(kind)) return PY_WORDS.filter(x => x.word.startsWith(`${kind}.`) && /\.[a-z]/.test(x.word)).map(x => ({ label: head + x.word.slice(kind.length), about: x.short }))
    if (KINDS.includes(head)) return PY_WORDS.filter(x => x.word.startsWith(`${head}.`) && /\.[A-Z]/.test(x.word)).map(x => ({ label: x.word, about: x.short }))
    return head === 'time' ? PY_WORDS.filter(x => /^(sleep|ticks)/.test(x.word)).map(x => ({ label: `time.${x.word}`, about: x.short })) : []
  })() : [...own.map(o => ({ label: o.name, about: `your ${o.kind}, line ${o.line}` })), ...PY_WORDS.filter(x => !x.word.includes('.')).map(x => ({ label: x.word, about: x.short }))]
  if (all.some(x => x.label === typed)) return []
  const t = typed.toLowerCase(); return all.filter(x => x.label.toLowerCase().startsWith(t)).sort((a, b) => +b.label.startsWith(typed) - +a.label.startsWith(typed)).slice(0, most)
}
export function pyWordAt(text: string, pos: number): { from: number; to: number; word: Word } | null {
  const clean = blankPy(text), start = clean.lastIndexOf('\n', pos - 1) + 1, stop = clean.indexOf('\n', pos), line = clean.slice(start, stop < 0 ? undefined : stop), at = pos - start
  for (const m of line.matchAll(/[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)?/g)) {
    if (at < m.index || at > m.index + m[0].length) continue
    const [name, part] = m[0].split('.'), kind = ownPyNames(clean).find(o => o.name === name)?.type
    const word = part === undefined ? findPyWord(name) : at > m.index + name.length ? findPyWord(m[0]) ?? (kind ? findPyWord(`${kind}.${part}`) : undefined) : findPyWord(name)
    return word ? { from: start + m.index, to: start + m.index + m[0].length, word } : null
  }
  return null
}
