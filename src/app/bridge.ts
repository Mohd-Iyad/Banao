// How the guide finds things on the page. The owner of each area fills in its functions when it appears, and puts null back when it goes.
import { signal } from '@preact/signals'
import type { Ref } from '../model/types'
import type { Target } from '../lessons/types'

/** Something in the circuit that can be pointed at */
export type Spot = { ref: Ref } | { part: string } | { wire: string }
interface ScreenBox { x: number; y: number; w: number; h: number }
export interface CanvasBridge {
  /** Middle and radius on the screen (page pixels) of a pin, hole, part or wire, and the box round what is drawn there. For a wire: the middle of it, taller than wide where it goes up or down. Null if it is not there. */
  find(t: Spot): { x: number; y: number; r: number; box: ScreenBox; /** the pieces of a wire, so that its label does not cover it */ way?: ScreenBox[] } | null
  /** Move or zoom the view so all of these can be seen */
  /** `look`: only to look at, not to click, so it may be smaller */
  reveal(t: Spot[], look?: boolean): void
}
export interface CodeBridge {
  /** Box on the screen of the code lines matching these patterns, cut to the visible area */
  find(line: string, to?: string): DOMRect | null
  reveal(line: string, to?: string): void
}
export const canvasBridge = signal<CanvasBridge | null>(null)
/** What the guide points at in the circuit. The circuit draws the marks itself, so they stay on the parts while things move. Spots in one group belong together. */
export const lit = signal<Spot[][]>([])
export const codeBridge = signal<CodeBridge | null>(null)
/** Goes up whenever something moved (scroll, zoom, resize), so the guide draws again */
export const moved = signal(0)
export const nudge = () => { moved.value++ }
/** Page elements that can be pointed at carry data-guide="run" and so on */
export type GuideName = Extract<Target, { el: string }>['el']

/** A small message beside the thing that was clicked */
export const tip = signal<{ text: string; x: number; y: number; action?: { label: string; do: () => void } } | null>(null)
export const say = (text: string, at: Element | { x: number; y: number }, action?: { label: string; do: () => void }) => {
  const r = at instanceof Element ? at.getBoundingClientRect() : null
  tip.value = { text, x: r ? r.left + r.width / 2 : (at as { x: number }).x, y: r ? r.top : (at as { y: number }).y, action }
}
