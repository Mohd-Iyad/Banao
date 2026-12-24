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
import styleMod from '../../node_modules/style-mod/LICENSE?raw'
import keyname from '../../node_modules/w3c-keyname/LICENSE?raw'
import crelt from '../../node_modules/crelt/LICENSE?raw'
import cluster from '../../node_modules/@marijn/find-cluster-break/LICENSE?raw'
import blockly from '../../node_modules/blockly/LICENSE?raw'
import { PARTS } from '../parts'
import { BOARD, type Credit, MODELS, OURS, PAGE } from './credits'
import { goHome } from './place'

/** The licence of each package. The build checks that the notice of every shipped package is on this page. */
const TEXT: Record<string, string> = { Blockly: `Copyright 2012 Google LLC\n\n${blockly}`,
  'Atkinson Hyperlegible Next': next, 'Atkinson Hyperlegible Mono': mono, Preact: preact, 'Preact Signals': signals, 'Three.js': three, meshoptimizer: meshopt, CodeMirror: codemirror, Lezer: [lezer, lezerCpp].join('\n\n'),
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
    <button type="button" class="btn" onClick={goHome}>Home page</button>
    <Part title="About Banao"><p>Banao is a free simulator for everyone who wants to learn or teach the basics of IoT, electronics and robotics at low cost: enthusiasts, learners, students, and people who run events and workshops. Its drawings, 3D models, lessons and sounds are its own work.</p>
      <p>Designed &amp; Developed by Mohd Iyad · Additional Testing by Salsabeel K.</p>
      <p>Banao is free software under the GNU General Public License 3.0. Everyone can read, use and change its <a href="https://github.com/Mohd-Iyad/Banao" target="_blank" rel="noopener noreferrer">source code<span class="sr">, opens in a new tab</span></a>.</p>
      <p><b>Banao is independent and not endorsed by Arduino.</b> The word Arduino is only used to say which code works here.</p></Part>
    <Part title="Made for Banao"><List of={OURS}><li><h3>3D models</h3><p>All {Object.keys(MODELS).length} are made by Banao's own scripts</p><p>By {makers().map(([by]) => by).join(' and ')}. GPL-3.0-only.</p>
      <details><summary>Who made which model</summary>{makers().map(([by, names]) => <p key={by}><b>{by}:</b> {names.join(', ')}</p>)}</details></li></List></Part>
    <Part title="The page"><List of={PAGE} /></Part>
    <Part title="The ESP boards"><p>Banao has no real ESP chip inside. Your ESP code is built for a stand-in chip that has the pins, the 3.3 V and the numbers of the real one. It is slower. It joins a practice Wi-Fi, and your browser opens the web pages for it, so it can only read sites that allow this.</p>
      <p>Banao is independent and not endorsed by Espressif. The names ESP32 and ESP8266 are only used to say which boards the code fits.</p></Part>
    <Part title="The board and its code"><List of={BOARD} />
      <p><a href="compiler/README.md" target="_blank" rel="noopener noreferrer">More about the compiler and its licences<span class="sr">, opens in a new tab</span></a></p></Part>
  </main>
}
