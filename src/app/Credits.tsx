import { wayBack } from './place'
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
import meshopt from '../../node_modules/meshoptimizer/LICENSE.md?raw'
import lezerCpp from '../../node_modules/@lezer/cpp/LICENSE?raw'
import python from '../../node_modules/@codemirror/lang-python/LICENSE?raw'
import lezerPython from '../../node_modules/@lezer/python/LICENSE?raw'
import styleMod from '../../node_modules/style-mod/LICENSE?raw'
import keyname from '../../node_modules/w3c-keyname/LICENSE?raw'
import crelt from '../../node_modules/crelt/LICENSE?raw'
import cluster from '../../node_modules/@marijn/find-cluster-break/LICENSE?raw'
import blockly from '../../node_modules/blockly/LICENSE?raw'
import { PARTS } from '../parts'
import { BOARD, CHIP, type Credit, MODELS, OURS, PAGE, PYTHON, REAL } from './credits'
import { TopRow } from './Back'

/** The licence of each package. The build checks that the notice of every shipped package is on this page. */
const TEXT: Record<string, string> = { Blockly: `Copyright 2012 Google LLC\n\n${blockly}`,
  'Atkinson Hyperlegible Next': next, 'Atkinson Hyperlegible Mono': mono, Preact: preact, 'Preact Signals': signals, 'Three.js': three, meshoptimizer: meshopt, CodeMirror: [codemirror, python].join('\n\n'), Lezer: [lezer, lezerCpp, lezerPython].join('\n\n'),
  'style-mod, w3c-keyname, crelt and find-cluster-break': [styleMod, keyname, crelt, cluster].join('\n\n'), avr8js, ArduinoJson: json,
}
const List = ({ of, children }: { of: Credit[]; children?: ComponentChildren }) => <ul class="credit-list">{children}{of.map(c => <li key={c.name}>
  <h3>{c.name}</h3><p>{c.what}</p><p>By {c.by}. {c.licence}.{c.from && <> <a href={c.from} target="_blank" rel="noopener noreferrer">Project page<span class="sr"> of {c.name}, opens in a new tab</span></a></>}</p>
  {TEXT[c.name] && <details><summary>Read the licence<span class="sr"> of {c.name}</span></summary><pre tabIndex={0}>{TEXT[c.name]}</pre></details>}
</li>)}</ul>
/** Who made which model, as [person, names of the parts] */
const makers = () => { const m = new Map<string, string[]>(); for (const [type, [, by]] of Object.entries(MODELS)) m.set(by, [...m.get(by) ?? [], PARTS[type]?.name ?? type]); return [...m] }
const Part = ({ title, children }: { title: string; children: ComponentChildren }) => <section><h2>{title}</h2>{children}</section>

export default function Credits() {
  return <main class="credits">
    <TopRow {...wayBack('credits')} />
    <Part title="About Banao"><p>Banao is a free simulator for everyone who wants to learn or teach the basics of IoT, electronics and robotics at low cost: enthusiasts, learners, students, and people who run events and workshops. Its drawings, 3D models, lessons and sounds are its own work.</p>
      <p>Designed &amp; Developed by Mohd Iyad</p>
      <p>Banao is free software under the GNU General Public License 3.0. Everyone can read, use and change its <a href="https://github.com/Mohd-Iyad/Banao" target="_blank" rel="noopener noreferrer">source code<span class="sr">, opens in a new tab</span></a>.</p>
      <p><b>Banao is independent and not endorsed by Arduino.</b> The word Arduino is only used to say which code works here.</p></Part>
    <Part title="Made for Banao"><List of={OURS}><li><h3>3D models</h3><p>All {Object.keys(MODELS).length} are made by Banao's own scripts</p><p>By {makers().map(([by]) => by).join(' and ')}. GPL-3.0-only.</p>
      <details><summary>Who made which model</summary>{makers().map(([by, names]) => <p key={by}><b>{by}:</b> {names.join(', ')}</p>)}</details></li></List></Part>
    <Part title="The page"><List of={PAGE} /></Part>
    <Part title="The ESP boards"><p>Your ESP code runs on a simulated ESP32 or ESP8266, with the program that a real board gets. On the page Build it for real you can choose a stand-in chip in its place, which needs no large download. Both join a practice Wi-Fi, and your browser opens the web pages for them, so they can only read sites that allow this.</p>
      <p>Banao is independent and not endorsed by Espressif. The names ESP32 and ESP8266 are only used to say which boards the code fits.</p></Part>
    <Part title="The check with the real ESP compiler"><p>It is on the page Build it for real, for the ESP boards. It tells you if your code fits a real board, and it builds the program for the simulated board.</p><List of={REAL} />
      <p><a href="esp/v1/LICENCES.txt" target="_blank" rel="noopener noreferrer">All its licences<span class="sr">, opens in a new tab</span></a> · <a href="esp/README.md" target="_blank" rel="noopener noreferrer">More about these files and their source code<span class="sr">, opens in a new tab</span></a></p></Part>
    <Part title="The simulated ESP32 and ESP8266"><p>They come at the first Run of such a board, unless you switched that off on the page Build it for real.</p><List of={CHIP} />
      <p><a href="esp/chip/LICENCES.txt" target="_blank" rel="noopener noreferrer">All its licences<span class="sr">, opens in a new tab</span></a></p></Part>
    <Part title="Python on the ESP32 boards"><p>It comes at the first Run of a program in Python.</p><List of={PYTHON} />
      <p><a href="esp/python/LICENCES.txt" target="_blank" rel="noopener noreferrer">All its licences<span class="sr">, opens in a new tab</span></a></p></Part>
    <Part title="The board and its code"><List of={BOARD} />
      <p><a href="compiler/README.md" target="_blank" rel="noopener noreferrer">More about the compiler and its licences<span class="sr">, opens in a new tab</span></a></p></Part>
  </main>
}
