import { useEffect, useRef } from 'preact/hooks'
import { board, edit, lang } from '../app/store'
import { type Lang, withLang } from '../python/files'
import { answer, asking, showBlocks, showCode, side } from '../blocks/side'

/** The head of the code panel on the workbench */
export function Switch() {
  const on = side.value
  return <div class="seg code-switch" role="group" aria-label="Write the program with">
    <button type="button" aria-pressed={on === 'code'} title="Type the code yourself" onClick={showCode}>Code</button>
    <button type="button" aria-pressed={on === 'blocks'} title="Build the program from blocks" onClick={showBlocks}>Blocks</button>
  </div>
}

/** C++ or Python, for a board that can run both. The program in the other language stays, and changing back brings it back. */
export function LangSwitch() {
  const to = (l: Lang) => edit(p => withLang(p, l, board.value))
  return <div class="seg code-switch code-lang" role="group" aria-label="Write the program in">
    <button type="button" aria-pressed={lang.value === 'c'} title="The language of the Arduino IDE" onClick={() => to('c')}>C++</button>
    <button type="button" aria-pressed={lang.value === 'python'} title="MicroPython: Python for small boards" onClick={() => to('python')}>Python</button>
  </div>
}

const WORDS = {
  typed: ['Blocks cannot read typed code', 'You changed the code by hand. Your blocks are still here, but they do not know about those changes.', 'Go back to my blocks', 'The typed changes are lost. Undo brings them back.'],
  other: ['Blocks cannot read typed code', 'Blocks make code, but they cannot be made from it. So you start with new ones.', 'Start with new blocks', 'This replaces the code. Undo brings it back.'],
}
/** Asks before typed code is replaced. It lies over the code, so the student sees what it is about. */
export function Ask() {
  const what = asking.value, box = useRef<HTMLDivElement>(null)
  useEffect(() => { if (what) box.current?.querySelector('button')?.focus() }, [what])
  if (!what) return null
  const [title, text, go, after] = WORDS[what], stay = () => { asking.value = null; document.querySelector<HTMLElement>('.code-switch button')?.focus() }
  return <div class="code-ask" role="alertdialog" aria-labelledby="ask-title" aria-describedby="ask-text" ref={box} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); stay() } }}>
    <h3 id="ask-title">{title}</h3><p id="ask-text">{text}</p>
    <button type="button" class="btn main" onClick={stay}>Stay with the code</button>
    <button type="button" class="btn" aria-describedby="ask-after" onClick={() => answer(what === 'typed' ? 'restore' : 'fresh')}>{go}</button>
    <p class="code-ask-after" id="ask-after">{after}</p>
  </div>
}
