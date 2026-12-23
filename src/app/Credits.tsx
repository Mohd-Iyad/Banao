import type { ComponentChildren } from 'preact'
import next from '@fontsource/atkinson-hyperlegible-next/LICENSE?raw'
import mono from '@fontsource/atkinson-hyperlegible-mono/LICENSE?raw'
import preact from '../../node_modules/preact/LICENSE?raw'
import signals from '../../node_modules/@preact/signals/LICENSE?raw'
import three from '../../node_modules/three/LICENSE?raw'
import codemirror from '../../node_modules/@codemirror/state/LICENSE?raw'
import lezer from '../../node_modules/@lezer/common/LICENSE?raw'
import avr8js from '../../node_modules/avr8js/LICENSE?raw'
import json from '../compiler/vendor/ArduinoJson.LICENSE.txt?raw'
import { goHome } from './place'

interface Credit { name: string; what: string; licence: string; text?: string; from: string }
const PAGE: Credit[] = [
  { name: 'Atkinson Hyperlegible Next', what: 'The letters on every page', licence: 'SIL Open Font License 1.1', text: next, from: 'https://github.com/googlefonts/atkinson-hyperlegible-next' },
  { name: 'Atkinson Hyperlegible Mono', what: 'The letters in the code box', licence: 'SIL Open Font License 1.1', text: mono, from: 'https://github.com/googlefonts/atkinson-hyperlegible-next-mono' },
  { name: 'Preact', what: 'Draws the page', licence: 'MIT', text: preact, from: 'https://preactjs.com' },
  { name: 'Preact Signals', what: 'Keeps every part of the page up to date', licence: 'MIT', text: signals, from: 'https://preactjs.com' },
  { name: 'Three.js', what: 'Draws the 3D view', licence: 'MIT', text: three, from: 'https://threejs.org' },
  { name: 'CodeMirror', what: 'The code box', licence: 'MIT', text: codemirror, from: 'https://codemirror.net' },
  { name: 'Lezer', what: 'Colours the words in the code', licence: 'MIT', text: lezer, from: 'https://lezer.codemirror.net' },
]
const BOARD: Credit[] = [
  { name: 'avr8js', what: 'Behaves like the chip on the board', licence: 'MIT', text: avr8js, from: 'https://github.com/wokwi/avr8js' },
  { name: 'avr-gcc-wasm, by edrys-labs', what: 'avr-gcc and binutils. They turn code into a program for the board, right here in the browser', licence: 'GNU General Public License 3.0', from: 'https://github.com/edrys-labs/avr-gcc-wasm' },
  { name: 'avr-libc', what: 'Basic functions for the chip', licence: 'Modified BSD licence', from: 'https://github.com/avrdudes/avr-libc' },
  { name: 'Arduino core for AVR, with the Servo and Wire libraries', what: 'Words such as digitalWrite and delay', licence: 'GNU Lesser General Public License 2.1 or later', from: 'https://github.com/arduino/ArduinoCore-avr' },
  { name: 'DHT sensor library, by Adafruit', what: 'Reads the temperature and humidity sensor', licence: 'MIT', from: 'https://github.com/adafruit/DHT-sensor-library' },
  { name: 'ArduinoJson, by Benoit Blanchon', what: 'Reads and writes data as JSON text', licence: 'MIT', text: json, from: 'https://arduinojson.org' },
  { name: 'Adafruit Unified Sensor', what: 'Used by the DHT sensor library', licence: 'Apache License 2.0', from: 'https://github.com/adafruit/Adafruit_Sensor' },
]
const List = ({ of }: { of: Credit[] }) => <ul class="credit-list">{of.map(c => <li key={c.name}>
  <h3>{c.name}</h3><p>{c.what}</p><p>{c.licence}. <a href={c.from} target="_blank" rel="noopener noreferrer">Project page<span class="sr"> of {c.name}, opens in a new tab</span></a></p>
  {c.text && <details><summary>Read the licence<span class="sr"> of {c.name}</span></summary><pre tabIndex={0}>{c.text}</pre></details>}
</li>)}</ul>
const Part = ({ title, children }: { title: string; children: ComponentChildren }) => <section><h2>{title}</h2>{children}</section>

export default function Credits() {
  return <main class="credits">
    <button type="button" class="btn" onClick={goHome}>Home page</button>
    <Part title="About Banao"><p>Banao is made for the AITM IoT club. Its drawings, 3D models, lessons and sounds are its own work.</p>
      <p>Made by Mohammed Iyad. Thanks to Salsabeel Kobattey.</p>
      <p>Banao is free software under the GNU General Public License 3.0. Everyone can read, use and change its <a href="https://github.com/Mohd-Iyad/Banao" target="_blank" rel="noopener noreferrer">source code<span class="sr">, opens in a new tab</span></a>.</p>
      <p><b>Banao is independent and not endorsed by Arduino.</b> The word Arduino is only used to say which code works here.</p></Part>
    <Part title="The page"><List of={PAGE} /></Part>
    <Part title="The ESP boards"><p>Banao has no real ESP chip inside. Your ESP code is built for a stand-in chip that has the pins, the 3.3 V and the numbers of the real one. It is slower, and its Wi-Fi is only for practice: it joins, but it cannot open web pages.</p>
      <p>Banao is independent and not endorsed by Espressif. The names ESP32 and ESP8266 are only used to say which boards the code fits.</p></Part>
    <Part title="The board and its code"><List of={BOARD} /></Part>
  </main>
}
