// Who made everything that Banao sends to a browser. The Credits page shows this list, and the build stops when a file or
// code package is missing from it (tools/check-build.ts). Write down only what is known for certain.

export type Size = 'small' | 'module' | 'board'
const IYAD = 'Mohammed Iyad', SALLU = 'Sallu-k', OWN = 'GPL-3.0-only'

/**
 * Every file in public/models: its size group, and who added it. All are made by the scripts in tools/blender.
 * The size group sets how large the file may be: small part 15 KB, module 40 KB, board 80 KB.
 */
export const MODELS: Record<string, [Size, string]> = {
  uno: ['board', IYAD], nano: ['board', IYAD], mega: ['board', IYAD], breadboard: ['module', IYAD],
  led: ['small', IYAD], rgbled: ['small', IYAD], resistor: ['small', IYAD], button: ['small', IYAD], potentiometer: ['small', IYAD], buzzer: ['small', IYAD],
  ldr: ['module', IYAD], ir: ['module', IYAD], hcsr04: ['module', IYAD], dht11: ['module', IYAD],
  servo: ['module', IYAD], motor: ['module', IYAD], relay: ['module', IYAD], battery9v: ['module', IYAD], supply: ['module', IYAD],
  npn: ['small', IYAD], pnp: ['small', IYAD], nmos: ['small', IYAD], pmos: ['small', IYAD], diode: ['small', IYAD], capacitor: ['small', IYAD], ecap: ['small', IYAD], inductor: ['small', IYAD], opamp: ['small', IYAD],
  esp32: ['board', SALLU], esp8266: ['board', SALLU], sevenseg: ['small', SALLU], switch: ['small', SALLU], lm35: ['small', SALLU],
  lcd1602: ['module', SALLU], oled: ['module', SALLU], pir: ['module', SALLU], soil: ['module', SALLU], gas: ['module', SALLU], l298n: ['module', SALLU],
  keypad: ['module', SALLU], remote: ['module', SALLU], lcd16: ['module', SALLU], neopixel: ['module', SALLU], matrix: ['module', SALLU], stepper: ['module', SALLU], bluetooth: ['module', SALLU],
  joystick: ['module', SALLU], fourdigit: ['module', SALLU], rtc: ['module', SALLU], rfid: ['module', SALLU], tilt: ['module', SALLU],
  hc595: ['small', IYAD], timer555: ['small', IYAD], hc08: ['small', IYAD], hc32: ['small', IYAD], hc04: ['small', IYAD], hc00: ['small', IYAD], hc86: ['small', IYAD], zener: ['small', IYAD], reg7805: ['small', IYAD], lm317: ['small', IYAD],
  sdcard: ['module', IYAD],
  dht22: ['small', IYAD], encoder: ['small', IYAD], touch: ['small', IYAD], sound: ['module', IYAD], flame: ['small', IYAD], rain: ['module', IYAD], siggen: ['module', IYAD], wordgen: ['module', IYAD],
  breadboard63: ['module', IYAD], ledbar: ['small', IYAD], switches8: ['small', IYAD],
  // One model for several parts: chips with 14 and 16 legs, and the small boards with three pins
  dip14: ['small', IYAD], dip16: ['small', IYAD], board3: ['small', IYAD],
}

/** Models that may be larger than their group. Each needs a reason, and the build prints it every time. */
export const LARGER: Record<string, [kb: number, why: string]> = {
  remote: [50, 'each of its 17 buttons is a piece that can go down'],
}

export interface Credit {
  name: string; what: string; by: string; licence: string
  /** Project page */
  from?: string
  /** Shipped files, without the letters a build adds to a name. `*` stands for anything, but pictures, models, sounds and fonts need their full name. */
  files?: string[]
  /** Code packages inside Banao's own files, and `vendor/...` for a file in a folder named vendor */
  packages?: string[]
}
const font = (name: string, weights: number[]) => weights.flatMap(w => ['woff2', 'woff'].map(e => `assets/atkinson-hyperlegible-${name}-latin-${w}-normal.${e}`))
const MARIJN = 'Marijn Haverbeke and others', V = 'compiler/v1/'

/** Made for Banao */
export const OURS: Credit[] = [
  { name: 'Logo', what: 'The badge and the name, also in the browser tab', by: IYAD, licence: OWN, files: ['favicon.svg'] },
  { name: 'Picture on the page for phones', what: 'A circuit running in Banao', by: IYAD, licence: OWN, files: ['phone.webp'] },
  { name: 'Drawings and icons', what: 'Drawn by the code of Banao, so there are no picture files', by: `${IYAD} and ${SALLU}`, licence: OWN },
  { name: 'Sounds', what: 'The buzzer and the beep of the meter are made by code while you listen. There are no sound files', by: `${IYAD} and ${SALLU}`, licence: OWN },
  { name: 'Lesson programs', what: 'The code of the lessons, already turned into programs. They include parts of the Arduino core below', by: `${IYAD} and ${SALLU}`, licence: `${OWN}, with parts under LGPL 2.1 or later`, files: ['programs/*.json'] },
]
export const PAGE: Credit[] = [
  { name: 'Atkinson Hyperlegible Next', what: 'The letters on every page and on the 3D parts', by: 'The Atkinson Hyperlegible Next Project Authors', licence: 'SIL Open Font License 1.1', from: 'https://github.com/googlefonts/atkinson-hyperlegible-next', files: font('next', [400, 600, 700]), packages: ['@fontsource/atkinson-hyperlegible-next'] },
  { name: 'Atkinson Hyperlegible Mono', what: 'The letters in the code box', by: 'The Atkinson Hyperlegible Mono Project Authors', licence: 'SIL Open Font License 1.1', from: 'https://github.com/googlefonts/atkinson-hyperlegible-next-mono', files: font('mono', [400, 600]), packages: ['@fontsource/atkinson-hyperlegible-mono'] },
  { name: 'Preact', what: 'Draws the page', by: 'Jason Miller', licence: 'MIT', from: 'https://preactjs.com', packages: ['preact'] },
  { name: 'Preact Signals', what: 'Keeps every part of the page up to date', by: 'Preact Team', licence: 'MIT', from: 'https://preactjs.com', packages: ['@preact/signals', '@preact/signals-core'] },
  { name: 'Three.js', what: 'Draws the 3D view', by: 'three.js authors', licence: 'MIT', from: 'https://threejs.org', packages: ['three'] },
  { name: 'meshoptimizer', what: 'Unpacks the 3D models', by: 'Arseny Kapoulkine', licence: 'MIT', from: 'https://github.com/zeux/meshoptimizer', packages: ['meshoptimizer'] },
  { name: 'CodeMirror', what: 'The code box', by: MARIJN, licence: 'MIT', from: 'https://codemirror.net', packages: ['codemirror', ...['autocomplete', 'commands', 'lang-cpp', 'language', 'lint', 'search', 'state', 'view'].map(p => `@codemirror/${p}`)] },
  { name: 'Lezer', what: 'Colours the words in the code', by: MARIJN, licence: 'MIT', from: 'https://lezer.codemirror.net', packages: ['common', 'cpp', 'highlight', 'lr'].map(p => `@lezer/${p}`) },
  { name: 'style-mod, w3c-keyname, crelt and find-cluster-break', what: 'Small helpers of the code box', by: MARIJN, licence: 'MIT', from: 'https://code.haverbeke.berlin/marijn', packages: ['style-mod', 'w3c-keyname', 'crelt', '@marijn/find-cluster-break'] },
  { name: 'Blockly', what: 'The blocks that fit together', by: 'Google and the Blockly contributors', licence: 'Apache License 2.0', from: 'https://www.blockly.com', packages: ['blockly'] },
]
export const BOARD: Credit[] = [
  { name: 'avr8js', what: 'Behaves like the chip on the board', by: 'Uri Shaked', licence: 'MIT', from: 'https://github.com/wokwi/avr8js', packages: ['avr8js'] },
  { name: 'avr-gcc-wasm', what: 'avr-gcc, binutils and ctags. They turn code into a program for the board, right here in the browser', by: 'edrys-labs, with the GNU tools inside. Banao changed compiler.js', licence: 'GNU General Public License 3.0', from: 'https://github.com/edrys-labs/avr-gcc-wasm', files: ['compiler/README.md', `${V}SHA256SUMS`, `${V}compiler.js`, `${V}preprocess.js`, ...['as', 'cc1plus', 'ctags', 'ld', 'objcopy'].flatMap(t => [`${V}${t}.mjs`, `${V}${t}.wasm`]), `${V}libs/libs.json`] },
  { name: 'avr-libc', what: 'Basic functions for the chip', by: 'The avr-libc authors', licence: 'Modified BSD licence', from: 'https://github.com/avrdudes/avr-libc', files: [`${V}sysroot.bin.gz`] },
  { name: 'Arduino core for AVR, with the Servo and Wire libraries', what: 'Words such as digitalWrite and delay', by: 'Arduino and others', licence: 'GNU Lesser General Public License 2.1 or later', from: 'https://github.com/arduino/ArduinoCore-avr', files: [`${V}sysroot.bin.gz`, `${V}libs/Servo.uno.bin.gz`, `${V}libs/Wire.uno.bin.gz`] },
  { name: 'DHT sensor library', what: 'Reads the temperature and humidity sensor', by: 'Adafruit', licence: 'MIT', from: 'https://github.com/adafruit/DHT-sensor-library', files: [`${V}libs/DHT_sensor_library.uno.bin.gz`] },
  { name: 'ArduinoJson', what: 'Reads and writes data as JSON text', by: 'Benoit Blanchon', licence: 'MIT', from: 'https://arduinojson.org', packages: ['vendor/ArduinoJson'] },
  { name: 'Adafruit Unified Sensor', what: 'Used by the DHT sensor library', by: 'Adafruit', licence: 'Apache License 2.0', from: 'https://github.com/adafruit/Adafruit_Sensor', files: [`${V}libs/Adafruit_Unified_Sensor.uno.bin.gz`] },
]
export const ALL = [...OURS, ...PAGE, ...BOARD]
