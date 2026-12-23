// Words the board knows, used for "Did you mean" and for saying what goes in the brackets.

/** name: [fewest things, most things, what to put in the brackets] */
export const FUNCTIONS: Record<string, [number, number, string]> = {
  pinMode: [2, 2, 'a pin and a mode'], digitalWrite: [2, 2, 'a pin and HIGH or LOW'], digitalRead: [1, 1, 'a pin'],
  analogWrite: [2, 2, 'a pin and a number'], analogRead: [1, 1, 'a pin'], analogReference: [1, 1, 'a kind of reference'],
  delay: [1, 1, 'a number'], delayMicroseconds: [1, 1, 'a number'], millis: [0, 0, 'nothing'], micros: [0, 0, 'nothing'],
  map: [5, 5, 'five numbers'], constrain: [3, 3, 'three numbers'], min: [2, 2, 'two numbers'], max: [2, 2, 'two numbers'], abs: [1, 1, 'a number'],
  random: [1, 2, 'one or two numbers'], randomSeed: [1, 1, 'a number'], tone: [2, 3, 'a pin and a note number'], noTone: [1, 1, 'a pin'],
  pulseIn: [2, 3, 'a pin and HIGH or LOW'], sqrt: [1, 1, 'a number'], pow: [2, 2, 'two numbers'], attachInterrupt: [3, 3, 'an interrupt, the name of a part, and when'], shiftOut: [4, 4, 'two pins, an order and a number'],
}
export const CONSTANTS = ['HIGH', 'LOW', 'OUTPUT', 'INPUT', 'INPUT_PULLUP', 'LED_BUILTIN', 'true', 'false', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'RISING', 'FALLING', 'CHANGE']
export const TYPES = ['void', 'int', 'long', 'float', 'double', 'bool', 'boolean', 'byte', 'char', 'unsigned', 'const', 'static', 'String', 'short', 'volatile', 'word', 'uint8_t', 'uint16_t', 'uint32_t', 'int8_t', 'int16_t', 'int32_t', 'size_t']
export const NUMBER_TYPES = ['int', 'long', 'float', 'double', 'bool', 'boolean', 'byte', 'unsigned', 'short', 'uint8_t', 'uint16_t', 'uint32_t', 'int8_t', 'int16_t', 'int32_t']
export const KEYWORDS = ['if', 'else', 'while', 'for', 'return', 'break', 'continue', 'do', 'switch', 'case', 'default']
/** C++ keeps these for itself, so they cannot be names */
export const RESERVED = [...KEYWORDS, 'new', 'delete', 'class', 'struct', 'enum', 'this', 'try', 'catch', 'throw', 'template', 'public', 'private', 'protected', 'operator', 'union', 'using', 'namespace', 'goto', 'register', 'signed', 'extern', 'inline', 'friend', 'virtual', 'typedef', 'typename', 'sizeof', 'and', 'or', 'not', 'xor', 'auto', 'asm', 'explicit', 'export', 'mutable']
/** What the things from each class can do: [fewest, most, what to put in the brackets] */
export const MEMBERS: Record<string, Record<string, [number, number, string]>> = {
  Serial: { begin: [1, 2, 'a speed'], print: [1, 2, 'something to show'], println: [0, 2, 'something to show'], available: [0, 0, 'nothing'], read: [0, 0, 'nothing'], write: [1, 2, 'a number'], parseInt: [0, 1, 'nothing'], parseFloat: [0, 1, 'nothing'], readString: [0, 0, 'nothing'], readStringUntil: [1, 1, "a letter in ' '"], flush: [0, 0, 'nothing'], end: [0, 0, 'nothing'], peek: [0, 0, 'nothing'], setTimeout: [1, 1, 'a number'] },
  Servo: { attach: [1, 3, 'a pin'], write: [1, 1, 'an angle'], writeMicroseconds: [1, 1, 'a number'], read: [0, 0, 'nothing'], detach: [0, 0, 'nothing'], attached: [0, 0, 'nothing'] },
  DHT: { begin: [0, 1, 'nothing'], readTemperature: [0, 2, 'nothing'], readHumidity: [0, 1, 'nothing'], computeHeatIndex: [2, 3, 'a temperature and a humidity'] },
  LiquidCrystal: { begin: [2, 3, 'how many letters across and how many rows'], print: [1, 2, 'something to show'], setCursor: [2, 2, 'two numbers'], clear: [0, 0, 'nothing'], home: [0, 0, 'nothing'], write: [1, 1, 'a number'], createChar: [2, 2, 'a number and a list'] },
  LiquidCrystal_I2C: { init: [0, 0, 'nothing'], backlight: [0, 0, 'nothing'], noBacklight: [0, 0, 'nothing'], print: [1, 2, 'something to show'], setCursor: [2, 2, 'two numbers'], clear: [0, 0, 'nothing'], home: [0, 0, 'nothing'], write: [1, 1, 'a number'] },
  Wire: { begin: [0, 1, 'nothing'], beginTransmission: [1, 1, 'an address'], endTransmission: [0, 1, 'nothing'], requestFrom: [2, 3, 'an address and a number'], write: [1, 2, 'a number'], read: [0, 0, 'nothing'], available: [0, 0, 'nothing'] },
}
/** Which library file each class or word comes from */
export const HEADER_OF: Record<string, string> = { Servo: 'Servo.h', DHT: 'DHT.h', DHT11: 'DHT.h', DHT22: 'DHT.h', LiquidCrystal: 'LiquidCrystal.h', LiquidCrystal_I2C: 'LiquidCrystal_I2C.h', Wire: 'Wire.h' }
/** Library files Banao really has */
export const HEADERS = ['Servo.h', 'DHT.h', 'LiquidCrystal.h', 'LiquidCrystal_I2C.h', 'Wire.h', 'Adafruit_Sensor.h', 'DHT_U.h', 'Arduino.h', 'math.h', 'stdlib.h', 'string.h', 'stdio.h']
/** Packed library files Banao has, by their name in public/compiler/v1/libs */
export const LIBRARIES = ['Servo', 'DHT_sensor_library', 'Adafruit_Unified_Sensor', 'LiquidCrystal', 'LiquidCrystal_I2C', 'Wire']
export const LIBRARIES_IN_WORDS = 'Banao has Servo, DHT, LiquidCrystal, LiquidCrystal_I2C and Wire.'

/** Typing mistakes between two words; swapping two neighbours counts as one */
export function distance(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
  }
  return d[a.length][b.length]
}
/** l, I and 1 look the same in many fonts */
const looks = (w: string) => w.toLowerCase().replace(/[i1]/g, 'l')
export interface Guess { word: string; /** Only capitals or look-alike letters differ, and only one word fits */ sure: boolean }
/** The closest word, earlier words winning ties, or null when nothing is close */
export function closest(word: string, list: string[]): Guess | null {
  const same = [...new Set(list)].filter(x => x !== word && looks(x) === looks(word))
  if (same.length) { const exact = same.find(x => x.toLowerCase() === word.toLowerCase()); return { word: exact ?? same[0], sure: same.length === 1 } }
  const limit = Math.min(2, Math.floor(word.length / 3)); let best: string | null = null, least = limit + 1
  for (const x of list) { const n = distance(word.toLowerCase(), x.toLowerCase()); if (x !== word && n < least) { best = x; least = n } }
  return best ? { word: best, sure: false } : null
}
