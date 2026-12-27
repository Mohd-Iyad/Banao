// The code box itself: CodeMirror with only the pieces students need. The text lives in the store; so does undo.
import { acceptCompletion, autocompletion, closeBrackets, closeBracketsKeymap, type CompletionContext } from '@codemirror/autocomplete'
import { indentLess, indentMore, standardKeymap, toggleComment } from '@codemirror/commands'
import { cppLanguage } from '@codemirror/lang-cpp'
import { bracketMatching, indentOnInput, indentUnit, syntaxHighlighting } from '@codemirror/language'
import { Annotation, Compartment, EditorState, type Extension, Prec } from '@codemirror/state'
import { EditorView, drawSelection, keymap, lineNumbers, type Command } from '@codemirror/view'
import { batch } from '@preact/signals'
import { nudge, say } from '../app/bridge'
import { board, code, lang, problems, project, redo, setCode, shownProblems, undo } from '../app/store'
import type { CodeProblem } from '../compiler/types'
import { typeOf } from '../parts/boards'
import { blankPy, suggestPy } from '../python/words'
import { colours } from './colours'
import { problemBoxes, showProblems } from './problemBoxes'
import { runningTint, showRunning } from './runningTint'
import type { Lit } from './runningLine'
import { naming, ownNames, suggest } from './suggest'
import { blank, difference, findLines, overBrace, spareBrace, withoutNumbers } from './text'
import { hasHelp, setHelp, wordHelp } from './wordHelp'

const fromStore = Annotation.define<boolean>()

/** `key` joins edits into one undo step; without it the edit is a step by itself */
const write = (text: string, key = '') => setCode(text, key)
export const replaceCode = (text: string) => write(text)
const storeText = () => code.value.replace(/\r\n?/g, '\n')

function complete(ctx: CompletionContext) {
  const word = ctx.matchBefore(/[A-Za-z_]\w*(?:\.\w*)?/); if (!word) return null
  const text = ctx.state.doc.toString(), before = text.slice(ctx.state.doc.lineAt(ctx.pos).from, word.from)
  if (lang.value === 'python') {
    if (blankPy(text)[word.from] === ' ' || /(?:^|[^.\w])(?:def|class|for|as)\s+$/.test(before)) return null
    const all = suggestPy(word.text, text); return all.length ? { from: word.from, options: all.map(s => ({ label: s.label, detail: s.about })), filter: false } : null
  }
  if (/^\s*#include/.test(before) || blank(text, true)[word.from] === ' ') return null
  const type = naming(before), found = suggest(word.text, ownNames(text), 6, typeOf(project.value, board.value)).filter(s => !type || (type === 'void' && (s.label === 'setup' || s.label === 'loop')))
  return found.length ? { from: word.from, options: found.map(s => ({ label: s.label, detail: s.about })), filter: false } : null
}

const skipBrace = (view: EditorView, from: number, to: number, text: string) => {
  if (lang.value === 'python') return false
  if (text === '{' && from === to && spareBrace(view.state.doc.toString())) {
    view.dispatch({ changes: { from, insert: text }, selection: { anchor: from + 1 }, scrollIntoView: true, userEvent: 'input.type' }); return true
  }
  const gap = text === '}' && from === to ? overBrace(view.state.doc.toString(), from) : null; if (!gap) return false
  view.dispatch({ changes: { from: gap.from, to: gap.to }, selection: { anchor: gap.after }, scrollIntoView: true, userEvent: 'input.type' })
  return true
}
const wide = () => lang.value === 'python' ? 4 : 2
/** Tab goes to the next step of 2 or 4 columns, or moves all selected lines */
const tab: Command = view => {
  const { from, to, empty } = view.state.selection.main; if (!empty && view.state.sliceDoc(from, to).includes('\n')) return indentMore(view)
  view.dispatch(view.state.replaceSelection(' '.repeat(wide() - (from - view.state.doc.lineAt(from).from) % wide())), { scrollIntoView: true, userEvent: 'input' })
  return true
}
/** Esc lets the next Tab leave the box, until another key is pressed */
const letGo = (speak: (text: string) => void): Command => view => {
  if (hasHelp(view)) view.dispatch({ effects: setHelp.of(null) })
  view.setTabFocusMode(true); speak('Press Tab to leave the code box.')
  return false
}
const travel = (go: () => void, back: () => void, did: string): Command => view => {
  const before = project.value, text = code.value; go()
  if (project.value !== before && code.value === text) {
    const at = view.coordsAtPos(view.state.selection.main.head)
    if (at) say(`That ${did} a change to the circuit, not the code.`, { x: at.left, y: at.top }, { label: 'Put it back', do: back })
  }
  return true
}

export interface CodeEditor {
  view: EditorView
  /** Show the store's text. After an undo the cursor goes to the change. */
  sync(): void
  problems(list: CodeProblem[]): void
  running(lit: Lit, follow: boolean): void
  find(line: string, to?: string): DOMRect | null
  reveal(line: string, to?: string): void
  destroy(): void
}

/** Python has its own colours, and steps of 4 columns. They only come when somebody writes Python. */
const inC: Extension = [cppLanguage, indentUnit.of('  '), EditorState.tabSize.of(2)]
const inPython = async (): Promise<Extension> => [(await import('@codemirror/lang-python')).pythonLanguage, indentUnit.of('    '), EditorState.tabSize.of(4)]

export function createEditor(parent: HTMLElement, speak: (text: string) => void): CodeEditor {
  let step = 0, end = -1, travelling = false, shown: CodeProblem[] = [], touched = -Infinity, waiting = 0
  const moving = (c: Command): Command => view => { travelling = true; try { return c(view) } finally { travelling = false } }
  const undoHere = moving(travel(undo, redo, 'undid')), redoHere = moving(travel(redo, undo, 'brought back'))
  const tellGuide = () => { waiting ||= requestAnimationFrame(() => { waiting = 0; nudge() }) }

  const language = new Compartment(); let written = 'c'
  const boxes = problemBoxes((v, { fix }) => {
    if (!fix) return
    const lines = v.state.doc.toString().split('\n'); lines[fix.line - 1] = fix.text
    write(lines.join('\n')); v.focus()
    v.dispatch({ selection: { anchor: v.state.doc.line(Math.min(v.state.doc.lines, fix.line)).to }, scrollIntoView: true })
    speak(`Line ${fix.line} is changed. Click Run to try it.`)
  })

  const view = new EditorView({ parent, state: EditorState.create({ doc: storeText(), extensions: [
    lineNumbers({ domEventHandlers: { mousedown: (v, block) => { v.focus(); v.dispatch({ selection: { anchor: block.from, head: Math.min(v.state.doc.length, block.to + 1) } }); return true } } }),
    drawSelection(), language.of(inC), indentOnInput(), bracketMatching(), Prec.high(EditorView.inputHandler.of(skipBrace)), closeBrackets(),
    syntaxHighlighting(colours), boxes.extension, runningTint, wordHelp(speak),
    autocompletion({ override: [complete], icons: false, maxRenderedOptions: 6, tooltipClass: () => 'code-list' }),
    Prec.high(keymap.of([
      { key: 'Mod-z', run: undoHere, stopPropagation: true, preventDefault: true },
      { key: 'Mod-y', run: redoHere, stopPropagation: true, preventDefault: true },
      { key: 'Mod-Shift-z', run: redoHere, stopPropagation: true, preventDefault: true },
      { key: 'Tab', run: acceptCompletion }, { key: 'Tab', run: tab, shift: indentLess },
      { key: 'Escape', run: letGo(speak) }, { key: 'Mod-/', run: toggleComment },
    ])),
    keymap.of([...closeBracketsKeymap, ...standardKeymap]),
    EditorView.contentAttributes.of({ 'aria-label': 'Code', 'aria-describedby': 'code-keys' }),
    EditorView.domEventHandlers({
      keydown: (e, v) => { if (!['Escape', 'Tab', 'Shift'].includes(e.key)) v.setTabFocusMode(false); return false },
      blur: (_, v) => { v.setTabFocusMode(false); return false },
      beforeinput: (e, v) => {
        // Several lines at once, as some keyboards and voice typing send them: the browser would put them in piece by piece
        if (e.inputType === 'insertText' && e.data?.includes('\n')) { e.preventDefault(); v.dispatch(v.state.replaceSelection(e.data), { userEvent: 'input.paste', scrollIntoView: true }); return true }
        if (e.inputType !== 'historyUndo' && e.inputType !== 'historyRedo') return false; e.preventDefault(); return (e.inputType === 'historyUndo' ? undoHere : redoHere)(v)
      },
      wheel: () => { touched = performance.now(); return false }, pointerdown: () => { touched = performance.now(); return false },
    }),
    EditorView.clipboardInputFilter.of(withoutNumbers),
    EditorView.updateListener.of(u => {
      if (u.geometryChanged || u.viewportChanged) tellGuide()
      if (!u.docChanged) return
      batch(() => {
        if (!u.transactions.some(tr => tr.annotation(fromStore))) {
          let from = Infinity, to = 0, lines = false
          u.changes.iterChanges((a, _b, _c, d, added) => { from = Math.min(from, a); to = Math.max(to, d); if (added.lines > 1) lines = true })
          if (lines || (end >= 0 && Math.abs(from - end) > 2) || u.transactions.some(tr => tr.isUserEvent('input.paste') || tr.isUserEvent('delete.cut') || tr.isUserEvent('input.complete'))) step++
          end = to; write(u.state.doc.toString(), `code${step}`)
        }
        const left = boxes.list(u.state), before = boxes.list(u.startState)
        // New problems may already be waiting in the store; those must not be lost
        if (shownProblems.peek() === shown && (left.length !== before.length || left.some((p, i) => p !== before[i]))) problems.value = shown = left
      })
    }),
  ] }) })
  view.scrollDOM.addEventListener('scroll', tellGuide, { passive: true })
  void document.fonts?.ready.then(() => view.requestMeasure())

  const range = (line: string, to?: string) => { const { doc } = view.state, at = findLines(doc.toString(), line, to); return at && { first: doc.line(at[0]), last: doc.line(at[1]) } }

  const syncText = () => {
    const text = storeText(), now = view.state.doc.toString(); if (text === now) return
    const d = difference(now, text), fresh = d.kept < Math.max(now.length, text.length) * 0.3; end = -1
    view.dispatch({
      changes: { from: d.from, to: d.to, insert: d.insert }, annotations: fromStore.of(true),
      ...(travelling ? { selection: { anchor: d.from + d.insert.length }, scrollIntoView: true } : fresh ? { selection: { anchor: 0 }, effects: EditorView.scrollIntoView(0, { y: 'start' }) } : {}),
    })
  }

  return {
    view,
    sync() {
      const now = lang.value; if (now !== written) { written = now; const put = (e: Extension) => { if (written === now) view.dispatch({ effects: language.reconfigure(e) }) }; if (now === 'c') put(inC); else void inPython().then(put, () => {}) }
      syncText()
    },
    problems(list) {
      if (list === shown) return
      shown = list
      const n = list.length ? Math.max(1, Math.min(view.state.doc.lines, Math.min(...list.map(p => p.line)))) : 0
      view.dispatch({ effects: [showProblems.of(list), ...(n ? [EditorView.scrollIntoView(view.state.doc.line(n).from, { y: 'start', yMargin: 50 })] : [])] })
      if (!n) return
      const first = list.find(p => p.line === Math.min(...list.map(q => q.line)))!
      speak(`${list.length === 1 ? 'There is 1 problem' : `There are ${list.length} problems`} in the code. ${first.title} ${first.help}`)
    },
    running(lit, follow) {
      const far = follow && lit.line !== null && lit.line <= view.state.doc.lines && performance.now() - touched > 3000
      view.dispatch({ effects: [showRunning.of(lit), ...(far ? [EditorView.scrollIntoView(view.state.doc.line(lit.line!).from, { y: 'nearest', yMargin: 24, x: 'nearest' })] : [])] })
    },
    find(line, to) {
      const at = range(line, to); if (!at) return null
      const box = view.scrollDOM.getBoundingClientRect(), text = view.contentDOM.getBoundingClientRect(), gutter = view.scrollDOM.querySelector('.cm-gutters')?.getBoundingClientRect().right ?? box.left
      const a = view.lineBlockAt(at.first.from), b = view.lineBlockAt(at.last.from), low = Array.isArray(b.type) ? b.type.find(x => x.from === at.last.from && x.to === at.last.to) ?? b : b
      const top = Math.max(box.top, view.documentTop + a.top), bottom = Math.min(box.top + view.scrollDOM.clientHeight, view.documentTop + low.bottom); if (bottom - top < 4) return null
      let left = Infinity, right = 0
      for (let n = at.first.number; n <= at.last.number; n++) {
        const l = view.state.doc.line(n), indent = l.text.search(/\S/); if (indent < 0) continue
        left = Math.min(left, view.coordsAtPos(l.from + indent, 1)?.left ?? Infinity); right = Math.max(right, view.coordsAtPos(l.to, -1)?.right ?? 0)
      }
      left = Math.max(gutter, Math.min(left, right) === Infinity ? text.left : left); right = Math.min(box.left + view.scrollDOM.clientWidth, Math.max(right, left + 24))
      return new DOMRect(left, top, Math.max(0, right - left), bottom - top)
    },
    reveal(line, to) {
      const at = range(line, to); if (!at) return
      const { clientHeight } = view.scrollDOM, tall = (at.last.number - at.first.number + 1) * view.defaultLineHeight > clientHeight - 20
      view.dispatch({ effects: EditorView.scrollIntoView(tall ? at.first.from : (at.first.number === at.last.number ? at.first.from : view.state.doc.line((at.first.number + at.last.number) >> 1).from), { y: tall ? 'start' : 'center', yMargin: 8 }) })
      tellGuide()
    },
    destroy() { cancelAnimationFrame(waiting); view.scrollDOM.removeEventListener('scroll', tellGuide); view.destroy() },
  }
}
