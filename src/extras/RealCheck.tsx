// On the page "Build it for real", for ESP boards: does the compiler of the real board accept this code?
import { useEffect, useState } from 'preact/hooks'
import { chipNote, onChip, setOnChip } from '../app/chip'
import type { EspBoard } from '../compiler/boards'
import { project } from '../app/store'
import { librariesOf } from '../libraries/library'
import { REAL_SIZE, type RealResult, realCheck } from '../compiler/real'

const NAME: Record<EspBoard, string> = { esp32: 'ESP32', esp8266: 'ESP8266' }
/** Megabytes at the first Run: the compiler and the chip */
const RUN_SIZE: Record<EspBoard, number> = { esp32: 11, esp8266: 6 }
const share = (a: number, b: number) => `${Math.max(1, Math.round(a / b * 100))}%`

export function RealCheck({ code, board }: { code: string; board: EspBoard }) {
  const [mb, setMb] = useState<number | null>(null), [r, setR] = useState<RealResult | null>(null), name = NAME[board]
  useEffect(() => setR(null), [code, board])
  const start = async () => { if (mb !== null) return; setR(null); setMb(0); const answer = await realCheck(code, board, n => setMb(n / 1e6), undefined, await librariesOf(project.peek())); setMb(null); setR(answer) }
  return <div class="rb-check">
    <h4>Check it with the real {name} compiler</h4>
    <p class="rb-note">Banao runs your code {onChip.value ? `on a simulated ${name}` : 'on a stand-in chip'}. This checks if the compiler for a real {name} accepts it too. The first time, it downloads about {REAL_SIZE[board]} MB, so use Wi-Fi and not mobile data.</p>
    <button type="button" class="btn small" aria-disabled={mb !== null} onClick={start}>{mb !== null ? 'Checking...' : r ? 'Check again' : 'Check my code'}</button>
    {mb !== null && <p>{mb > 0.05 ? `${mb.toFixed(1)} MB have arrived. Then the check takes a few seconds.` : 'This takes a few seconds.'}</p>}
    <div role="status">
      {r && 'failed' in r && <p class="rb-bad"><b>The check could not finish.</b> {r.failed === 'memory' ? 'This computer has too little free memory for it. Close other tabs and programs' : 'Look at the internet connection, close other tabs'}, and try again. This says nothing about your code.</p>}
      {r && 'ok' in r && r.ok && <p class="rb-good"><b>The real compiler accepts your code.</b> It fills {share(r.size.flash, r.size.flashMax)} of the room for programs and {share(r.size.ram, r.size.ramMax)} of the memory. Now try it on the board with the Arduino IDE.</p>}
      {r && 'ok' in r && !r.ok && <div class="rb-bad"><p><b>The real compiler does not accept your code yet.</b></p><ul>{r.problems.map(p => <li key={`${p.line} ${p.title}`}><b>{p.title}</b> {p.help}{p.raw && <details><summary>What the compiler said</summary><pre>{p.raw}</pre></details>}</li>)}</ul></div>}
    </div>
    <div class="rb-chip">
      <label><input type="checkbox" checked={onChip.value} onChange={e => setOnChip(e.currentTarget.checked)} /> <b>Run on a simulated {name}</b></label>
      <p class="rb-note">The Run button then builds the same program that a real board gets, with the real libraries, and a simulated {name} runs it. The first time, it downloads about {RUN_SIZE[board]} MB. After each change to your code, Run takes a few seconds longer. If that is too slow on your computer, switch this off.</p>
      {chipNote.value && <p class="rb-note" role="status">{chipNote.value}</p>}
    </div>
  </div>
}
