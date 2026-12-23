// Which line of the student's code led to the library code that is running? Read from the return addresses the chip keeps.
interface Chip { readonly SP: number; readonly pc: number; readonly data: Uint8Array; readonly progMem: Uint16Array }
const isCall = (w: number) => (w & 0xfe0e) === 0x940e, isJump = (w: number) => (w & 0xfe0e) === 0x940c
/** Goes outwards through the calls. `lineAt` gives the student's line at an address in bytes, or 0. */
export function callerLine(cpu: Chip, top: number, lineAt: (address: number) => number): number {
  const last = Math.min(top, cpu.SP + 160), code = cpu.progMem; let inner = cpu.pc
  for (let i = cpu.SP + 1; i < last; i++) {
    const back = cpu.data[i] << 8 | cpu.data[i + 1]; if (back < 2) continue
    // Only a number that points just behind a call is a return address
    const long = isCall(code[back - 2]), short = (code[back - 1] & 0xf000) === 0xd000; if (!long && !short && code[back - 1] !== 0x9509) continue
    const line = lineAt((back - 1) * 2); if (line) return line
    // A function of the student that is no longer there: its last statement jumped to the library and did not call it
    const start = long ? code[back - 1] : short ? back + ((code[back - 1] & 0xfff) << 20 >> 20) : 0
    if (start && lineAt(start * 2)) {
      let best = 0, near = -1
      for (let w = start; w < start + 4000 && lineAt(w * 2); w++) {
        const far = isJump(code[w]), to = far ? code[w + 1] : (code[w] & 0xf000) === 0xc000 ? w + 1 + ((code[w] & 0xfff) << 20 >> 20) : -1
        if (to >= 0 && to <= inner && to > near && !lineAt(to * 2)) { near = to; best = lineAt(w * 2) }
        if (far || isCall(code[w])) w++
      }
      if (best) return best
    }
    inner = back
  }
  return 0
}
