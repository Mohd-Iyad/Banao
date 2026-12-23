import { findLines } from '../code/text'
import { code } from './store'

/** Text that finds exactly this line of the code (from 1), or null if an earlier line has the same words */
export function lineText(n: number): string | null {
  const t = code.value.split('\n')[n - 1]?.trim(); return t && findLines(code.value, t)?.[0] === n ? t : null
}
