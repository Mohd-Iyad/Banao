import { signal } from '@preact/signals'
import type { ComponentType } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { nudge } from '../app/bridge'
import { making } from '../app/making'
import { screen } from '../app/store'
import { showCode, side, watchSide } from '../blocks/side'
import './code.css'
import { CodeBox } from './CodeBox'
import { Divider } from './Divider'
import { SerialArea, type Volts } from './SerialArea'
import { Ask, Switch } from './Switch'

const USUAL = 57
/** How much of the height the code gets, in percent. The smallest sizes are in code.css. */
const share = signal(USUAL)

export interface CodePanelProps { volts?: Volts; /** The lesson's own code. Shows "Reset code" when the student's code is different. */ resetTo?: string | null }

/** Not in one line with "then": the build would leave a style sheet that does not arrive without an answer */
const getBlocks = () => import('../blocks/BlocksView')
let View: ComponentType<{ volts?: Volts }> | null = null
/** Blockly is large, so it is only downloaded when somebody opens the blocks */
function Blocks({ volts }: { volts?: Volts }) {
  const [, again] = useState(0), [failed, setFailed] = useState(false)
  const load = () => { setFailed(false); getBlocks().then(m => { View = m.BlocksView; again(n => n + 1) }, () => setFailed(true)) }
  useEffect(() => { if (!View) load() }, [])
  if (View) return <View volts={volts} />
  return <><div class="code-bar"><Switch /></div>{failed
    ? <div class="piece-note" role="alert"><p>The blocks could not be downloaded. Check the internet connection.</p><button type="button" class="btn main" onClick={load}>Try again</button> <button type="button" class="btn" onClick={showCode}>Back to the code</button></div>
    : <div class="piece-note"><p>Getting the blocks ready...</p></div>}</>
}

export default function CodePanel({ volts, resetTo }: CodePanelProps) {
  const bench = screen.value === 'bench', blocks = bench && side.value === 'blocks'
  useEffect(() => bench ? watchSide() : undefined, [bench])
  useEffect(() => { requestAnimationFrame(nudge) }, [blocks])
  if (blocks) return <div class="code-panel blocks-on"><Blocks volts={volts} /></div>
  const reading = making.value && !making.value.wrong && (making.value.stage === 'check' || making.value.stage === 'build')
  return <div class={`code-panel${reading ? ' reading' : ''}${bench ? ' switched' : ''}`} style={{ gridTemplateRows: `var(--code-head) minmax(var(--code-least), ${share.value}fr) 9px minmax(var(--serial-least), ${100 - share.value}fr)` }}>
    <CodeBox resetTo={resetTo} head={bench && <Switch />} />
    <Divider share={share} usual={USUAL} head={bench ? 48 : 40} what="code box" />
    <SerialArea volts={volts} />
    {bench && <Ask />}
  </div>
}
