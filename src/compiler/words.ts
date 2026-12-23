// Words the board knows, used for "Did you mean" and for saying what goes in the brackets.
import type { BoardType } from './boards.ts'

/** name: [fewest things, most things, what to put in the brackets] */
export const FUNCTIONS: Record<string, [number, number, string]> = {
  pinMode: [2, 2, 'a pin and a mode'], digitalWrite: [2, 2, 'a pin and HIGH or LOW'], digitalRead: [1, 1, 'a pin'],
  analogWrite: [2, 2, 'a pin and a number'], analogRead: [1, 1, 'a pin'], analogReference: [1, 1, 'a kind of reference'],
  delay: [1, 1, 'a number'], delayMicroseconds: [1, 1, 'a number'], millis: [0, 0, 'nothing'], micros: [0, 0, 'nothing'],
  map: [5, 5, 'five numbers'], constrain: [3, 3, 'three numbers'], min: [2, 2, 'two numbers'], max: [2, 2, 'two numbers'], abs: [1, 1, 'a number'],
  random: [1, 2, 'one or two numbers'], randomSeed: [1, 1, 'a number'], tone: [2, 3, 'a pin and a note number'], noTone: [1, 1, 'a pin'],
  pulseIn: [2, 3, 'a pin and HIGH or LOW'], sqrt: [1, 1, 'a number'], pow: [2, 2, 'two numbers'], attachInterrupt: [3, 3, 'an interrupt, the name of a part, and when'], shiftOut: [4, 4, 'two pins, an order and a number'],
}
/** Only on the ESP boards */
const ESP_FUNCTIONS: Record<BoardType, typeof FUNCTIONS> = {
  uno: {},
  esp32: {
    ledcAttach: [3, 3, 'a pin, a speed like 5000 and the number 8'], ledcWrite: [2, 2, 'a pin and a number'], ledcWriteTone: [2, 2, 'a pin and a note number'], ledcDetach: [1, 1, 'a pin'], dacWrite: [2, 2, 'pin 25 or 26 and a number from 0 to 255'],
    analogReadMilliVolts: [1, 1, 'a pin'], analogReadResolution: [1, 1, 'a number of bits'], analogWriteResolution: [2, 2, 'a pin and a number of bits'], analogWriteFrequency: [2, 2, 'a pin and a speed'], detachInterrupt: [1, 1, 'a pin'],
  },
  esp8266: { analogReadMilliVolts: [1, 1, 'a pin'], analogWriteRange: [1, 1, 'a number'], analogWriteResolution: [1, 1, 'a number of bits'], analogWriteFreq: [1, 1, 'a speed'], detachInterrupt: [1, 1, 'a pin'] },
}
export const functionsOf = (b: BoardType) => b === 'uno' ? FUNCTIONS : { ...FUNCTIONS, ...ESP_FUNCTIONS[b] }
export const CONSTANTS = ['HIGH', 'LOW', 'OUTPUT', 'INPUT', 'INPUT_PULLUP', 'LED_BUILTIN', 'true', 'false', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'RISING', 'FALLING', 'CHANGE']
export const constantsOf = (b: BoardType) => b === 'uno' ? CONSTANTS : [...CONSTANTS.filter(c => !/^A\d$/.test(c)), 'INPUT_PULLDOWN', 'WL_CONNECTED', ...(b === 'esp8266' ? ['A0', 'D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8'] : [])]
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
  LiquidCrystal_I2C: {
    init: [0, 0, 'nothing'], begin: [0, 0, 'nothing'], backlight: [0, 0, 'nothing'], noBacklight: [0, 0, 'nothing'], print: [1, 2, 'something to show'], clear: [0, 0, 'nothing'], home: [0, 0, 'nothing'], setCursor: [2, 2, 'a place (0 to 15) and a line (0 or 1)'], write: [1, 1, 'a number'],
    createChar: [2, 2, 'a number from 0 to 7 and a list of 8 rows'], display: [0, 0, 'nothing'], noDisplay: [0, 0, 'nothing'], cursor: [0, 0, 'nothing'], noCursor: [0, 0, 'nothing'], blink: [0, 0, 'nothing'], noBlink: [0, 0, 'nothing'], scrollDisplayLeft: [0, 0, 'nothing'], scrollDisplayRight: [0, 0, 'nothing'],
  },
  Adafruit_SSD1306: {
    begin: [2, 4, 'SSD1306_SWITCHCAPVCC and an address like 0x3C'], display: [0, 0, 'nothing'], clearDisplay: [0, 0, 'nothing'], print: [1, 2, 'something to show'], println: [0, 2, 'something to show'], write: [1, 1, 'a number'],
    setCursor: [2, 2, 'how far right (0 to 127) and how far down (0 to 63)'], setTextSize: [1, 1, 'a size, such as 1 or 2'], setTextColor: [1, 2, 'SSD1306_WHITE'], setTextWrap: [1, 1, 'true or false'], setRotation: [1, 1, 'a number from 0 to 3'],
    drawPixel: [3, 3, 'a place (two numbers) and SSD1306_WHITE'], drawLine: [5, 5, 'two places (four numbers) and SSD1306_WHITE'], drawFastHLine: [4, 4, 'a place, a width and SSD1306_WHITE'], drawFastVLine: [4, 4, 'a place, a height and SSD1306_WHITE'],
    drawRect: [5, 5, 'a place, a width, a height and SSD1306_WHITE'], fillRect: [5, 5, 'a place, a width, a height and SSD1306_WHITE'], drawRoundRect: [6, 6, 'a place, a width, a height, a corner size and SSD1306_WHITE'], fillRoundRect: [6, 6, 'a place, a width, a height, a corner size and SSD1306_WHITE'],
    drawCircle: [4, 4, 'a middle (two numbers), a size and SSD1306_WHITE'], fillCircle: [4, 4, 'a middle (two numbers), a size and SSD1306_WHITE'], drawTriangle: [7, 7, 'three places (six numbers) and SSD1306_WHITE'], fillTriangle: [7, 7, 'three places (six numbers) and SSD1306_WHITE'],
    drawBitmap: [6, 6, 'a place, a picture, a width, a height and SSD1306_WHITE'], fillScreen: [1, 1, 'SSD1306_WHITE'], invertDisplay: [1, 1, 'true or false'], dim: [1, 1, 'true or false'], width: [0, 0, 'nothing'], height: [0, 0, 'nothing'],
  },
  WiFi: { begin: [1, 2, 'the name and the password of the network'], status: [0, 0, 'nothing'], localIP: [0, 0, 'nothing'], SSID: [0, 0, 'nothing'], isConnected: [0, 0, 'nothing'], mode: [1, 1, 'WIFI_STA'], disconnect: [0, 1, 'nothing'], reconnect: [0, 0, 'nothing'], setHostname: [1, 1, 'a name'] },
  Wire: { begin: [0, 2, 'nothing'], beginTransmission: [1, 1, 'an address'], endTransmission: [0, 1, 'nothing'], requestFrom: [2, 3, 'an address and a number'], write: [1, 2, 'a number'], read: [0, 0, 'nothing'], available: [0, 0, 'nothing'] },
}
/** Which library file each class or word comes from */
export const HEADER_OF: Record<string, string> = { Servo: 'Servo.h', DHT: 'DHT.h', DHT11: 'DHT.h', DHT22: 'DHT.h', Wire: 'Wire.h', LiquidCrystal_I2C: 'LiquidCrystal_I2C.h', Adafruit_SSD1306: 'Adafruit_SSD1306.h', SSD1306_WHITE: 'Adafruit_SSD1306.h', SSD1306_SWITCHCAPVCC: 'Adafruit_SSD1306.h', U8G2_SSD1306_128X64_NONAME_F_HW_I2C: 'U8g2lib.h', U8G2_SSD1306_128X64_NONAME_1_HW_I2C: 'U8g2lib.h', U8G2_R0: 'U8g2lib.h', U8X8_SSD1306_128X64_NONAME_HW_I2C: 'U8x8lib.h' }
/** The ESP boards have their own servo and Wi-Fi files */
export const headersOf = (b: BoardType): Record<string, string> => b === 'uno' ? HEADER_OF : { ...HEADER_OF, Servo: b === 'esp32' ? 'ESP32Servo.h' : 'Servo.h', WiFi: b === 'esp32' ? 'WiFi.h' : 'ESP8266WiFi.h', WL_CONNECTED: b === 'esp32' ? 'WiFi.h' : 'ESP8266WiFi.h' }
/** Library files Banao really has */
export const HEADERS = ['Servo.h', 'DHT.h', 'Wire.h', 'LiquidCrystal_I2C.h', 'Adafruit_SSD1306.h', 'Adafruit_GFX.h', 'U8g2lib.h', 'U8x8lib.h', 'ESP32Servo.h', 'WiFi.h', 'ESP8266WiFi.h', 'Adafruit_Sensor.h', 'DHT_U.h', 'EEPROM.h', 'NewPing.h', 'Bounce2.h', 'ezButton.h', 'Preferences.h', 'Ticker.h', 'Arduino.h', 'math.h', 'stdlib.h', 'string.h', 'stdio.h']
/** Packed library files Banao has, by their name in public/compiler/v1/libs */
export const LIBRARIES = ['Servo', 'DHT_sensor_library', 'Adafruit_Unified_Sensor', 'Wire']
export const LIBRARIES_IN_WORDS = 'Banao has Servo, DHT, Wire, EEPROM, NewPing, Bounce2, ezButton, LiquidCrystal_I2C, Adafruit_SSD1306 and U8g2, and WiFi on the ESP boards.'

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
