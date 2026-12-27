// The small colour light on the newer ESP boards: it takes its colour as a message, like each light of a light stick.
/** A pulse longer than this is a 1. HIGH for longer than REST is no message. After a pause a new message begins. In microseconds. */
const ONE = 0.55, REST = 2, PAUSE = 280

export interface Glow { /** The pin changes, at this cycle */ pin(high: boolean, cycle: number): void; /** "rrggbb" */ readonly colour: string; /** The brightest of its three colours, 0 to 1 */ readonly level: number }
export function createGlow(hz: number): Glow {
  const us = hz / 1e6; let was = false, rose = 0, last = -Infinity, count = 0, got = 0, now = 0
  return {
    pin(high, cycle) {
      if (high === was) return
      was = high; if (cycle - last > PAUSE * us) count = got = 0; last = cycle
      if (high) { rose = cycle; return }
      if (cycle - rose > REST * us || count > 23) return // what is left over is for lights behind this one
      got = got << 1 | +(cycle - rose > ONE * us); if (++count === 24) now = got
    },
    // Green comes first on the wire
    get colour() { return ((now >> 8 & 255) << 16 | now >> 16 << 8 | now & 255).toString(16).padStart(6, '0') },
    get level() { return Math.max(now >> 16, now >> 8 & 255, now & 255) / 255 },
  }
}
