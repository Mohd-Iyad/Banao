import type { Ref } from '../model/types'
import type { Expect } from './types'

export type Value = number | string | boolean | undefined
/** Where the answers come from: the live page, or a hidden check */
export interface ExpectContext {
  state(part: string, key: string): Value
  volts(ref: Ref): number | undefined
  control(name: string): number | boolean | undefined
  said: string
  blinks(part: string): number
  joined(a: Ref, b: Ref): boolean
  /** Only on the live page */
  running?: boolean
}

const compare = (v: Value, e: { above?: number; below?: number; is?: string | boolean }) => {
  if (e.is !== undefined) return typeof e.is === 'boolean' ? !!v === e.is : v === e.is
  if (typeof v !== 'number') return false
  return (e.above === undefined || v > e.above) && (e.below === undefined || v < e.below)
}
const matches = (text: string, pattern: string) => { try { return new RegExp(pattern, 'm').test(text) } catch { return text.includes(pattern) } }

export function test(e: Expect, c: ExpectContext): boolean {
  if ('all' in e) return e.all.every(x => test(x, c))
  if ('any' in e) return e.any.some(x => test(x, c))
  if ('part' in e) { const v = c.state(e.part, e.key); return 'like' in e ? typeof v === 'string' && matches(v, e.like) : compare(v, e) }
  if ('ref' in e) return compare(c.volts(e.ref), e)
  if ('control' in e) return compare(c.control(e.control), e)
  if ('said' in e) return matches(c.said, e.said) !== !!e.not
  if ('blinks' in e) { const n = c.blinks(e.blinks); return n >= (e.atLeast ?? 0) && n <= (e.atMost ?? Infinity) }
  if ('running' in e) return !!c.running
  return c.joined(...e.joined) !== !!e.not
}

/** The first pin or hole that a check reads */
export const measured = (e: Expect): Ref | undefined => 'all' in e ? e.all.map(measured).find(Boolean) : 'ref' in e ? e.ref : undefined
