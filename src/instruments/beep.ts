let ctx: AudioContext | null = null
/** One short, quiet beep */
export function beep() {
  try {
    ctx ??= new AudioContext(); const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime
    o.frequency.value = 1000; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.08, t + 0.01); g.gain.setValueAtTime(0.08, t + 0.16); g.gain.linearRampToValueAtTime(0, t + 0.18)
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.2)
  } catch { /* no sound on this computer: the word "Beep!" is still there */ }
}
