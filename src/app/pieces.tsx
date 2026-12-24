// The big pieces of the page are built and downloaded separately. A piece that fails, or does not exist yet, never takes the rest down.
import { Component, type ComponentChildren, type ComponentType } from 'preact'
import { useEffect, useState } from 'preact/hooks'

type Module = Record<string, unknown>
const files = import.meta.glob<Module>([
  './Wiring.tsx', '../editor/PartsDrawer.tsx', '../code/CodePanel.tsx', '../view3d/View3D.tsx', '../instruments/InstrumentsBar.tsx',
  '../save/FileMenu.tsx', '../extras/ExtrasMenu.tsx', '../extras/RealPage.tsx', '../lessons/data/index.ts', './Credits.tsx',
  '../organise/Organise.tsx',
])
const loaded = new Map<string, Module>()

export const exists = (path: string) => path in files
/** Null if this piece has not been built */
export async function fetchPiece(path: string): Promise<Module | null> {
  if (!files[path]) return null
  const m = loaded.get(path) ?? await files[path](); loaded.set(path, m); return m
}
export const got = (path: string) => loaded.get(path) ?? null

class Guard extends Component<{ what: string; children: ComponentChildren }, { broken: boolean }> {
  override state = { broken: false }
  static override getDerivedStateFromError() { return { broken: true } }
  override componentDidCatch(e: unknown) { console.error(e) }
  override render() {
    return this.state.broken ? <div class="piece-note" role="alert"><p>{this.props.what} stopped working. Your work is still here.</p><button class="btn" onClick={() => this.setState({ broken: false })}>Show it again</button></div> : this.props.children
  }
}

interface Props { from: string; name: string; /** "The wiring area" */ what: string; /** Say nothing if it does not exist */ quiet?: boolean; with?: Record<string, unknown> }
export function Piece({ from, name, what, quiet, with: props }: Props) {
  const [, again] = useState(0), [failed, setFailed] = useState(false), m = loaded.get(from)
  const load = () => { setFailed(false); fetchPiece(from).then(() => again(n => n + 1), () => setFailed(true)) }
  useEffect(() => { if (!m && files[from]) load() }, [from])
  if (m) { const View = (m[name] ?? m.default) as ComponentType<Record<string, unknown>> | undefined; if (View) return <Guard what={what}><View {...props} /></Guard> }
  if (failed) return <div class="piece-note" role="alert"><p>{what} could not be downloaded. Check the internet connection.</p><button class="btn" onClick={load}>Try again</button></div>
  return quiet ? null : <div class="piece-note"><p>{files[from] ? `Getting ${what.replace(/^[A-Z](?=[a-z])/, a => a.toLowerCase())} ready...` : `${what} is not ready yet.`}</p></div>
}
