// How a program in Python gets onto the simulated ESP32: over the serial port, as Thonny does it on a real one
const RAW = '\x01', FRIENDLY = '\x02', GO = '\x04'
/** The serial port of the chip holds 128 bytes, and MicroPython empties it all the time */
const PIECE = 100, PIECE_MS = 10, BLOCK = 400
const LONG = 5000

export interface Line {
  /** Sends this, and lets the chip run for so many milliseconds */
  send(text: string, ms?: number): void
  /** Lets the chip run until it says these words, and gives everything it said. Throws if it does not say them in time. */
  until(words: string, ms: number): string
}
export function putFiles(files: { name: string; text: string }[], { send, until }: Line) {
  const run = (code: string) => {
    for (let i = 0; i < code.length; i += PIECE) send(code.slice(i, i + PIECE), PIECE_MS)
    send(GO); const said = until('\x04>', LONG); if (said !== 'OK\x04\x04>') throw new Error(`MicroPython says ${said.slice(0, 200)}`)
  }
  until('>>> ', 20_000); send(RAW); until('\n>', LONG)
  for (const { name, text } of files) {
    const bytes = new TextEncoder().encode(text); run(`f=open(${JSON.stringify(name)},'wb')`)
    for (let i = 0; i < bytes.length; i += BLOCK) run(`f.write(bytes.fromhex('${Array.from(bytes.subarray(i, i + BLOCK), b => b.toString(16).padStart(2, '0')).join('')}'))and None`)
    run('f.close()')
  }
  // Ctrl+D starts Python again, and with it main.py
  send(FRIENDLY); until('>>> ', LONG); send(GO); until('MPY: soft reboot\r\n', LONG)
}

/** The Serial monitor has no moving cursor. Leaves out the signs that move it, and lets one that goes back take away a letter. */
export function readable(put: (byte: number) => void) {
  let order = 0
  return (byte: number) => {
    if (order === 1) { order = byte === 0x5b ? 2 : 0; return }
    if (order === 2) { if (byte >= 0x40) order = 0; return }
    if (byte === 27) { order = 1; return }
    if (byte !== 8) put(byte)
  }
}
