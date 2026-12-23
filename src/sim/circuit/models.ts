// Part equations. Each eval* function writes the current and its slopes into `out`, so nothing is allocated while solving.

/** Thermal voltage at 27 C */
export const VT = 0.02585
/** Above this current a junction goes on as a straight line, so numbers stay finite */
const TOP_AMPS = 1000
/** A zener is at its rated voltage at this current */
const ZENER_AMPS = 5e-3
const ZENER_SLOPE = 0.03
/** Rise of MOSFET current with drain voltage, per volt */
const LAMBDA = 0.005

export const out = new Float64Array(3)

/** One pn junction with a little series resistance hidden inside: i = gs * v + i0 near the present point */
export class Junction {
  is = 0; nvt = 1; rs = 0; vz = 0
  /** Junction voltage the line was drawn at */
  vj = 0
  gs = 0
  i0 = 0
  /** Slope and offset without the series resistance */
  g = 0
  c = 0
  private crit = 0
  private top = 0

  set(is: number, n: number, rs: number, vz: number): void {
    if (is === this.is && n * VT === this.nvt && rs === this.rs && vz === this.vz) return
    this.is = is; this.nvt = n * VT; this.rs = rs; this.vz = vz
    this.crit = this.nvt * Math.log(this.nvt / (1.4 * is))
    this.top = this.nvt * Math.log(TOP_AMPS / is)
    this.draw(this.vj)
  }

  /** Draw the straight line at junction voltage v. Returns the true current there. */
  draw(v: number): number {
    const { is, nvt, top } = this
    let i: number, g: number
    // Far below zero nothing flows: an exact 0 keeps the matrix sparse
    if (v < -40 * nvt) { i = -is; g = 0 }
    else if (v < top) { const e = is * Math.exp(v / nvt); i = e - is; g = e / nvt }
    else { g = TOP_AMPS / nvt; i = TOP_AMPS - is + g * (v - top) }
    if (this.vz > 0) {
      const u = -v - this.vz
      if (u < -40 * ZENER_SLOPE) { /* not breaking down */ }
      else if (u < ZENER_TOP) { const e = ZENER_AMPS * Math.exp(u / ZENER_SLOPE); i -= e; g += e / ZENER_SLOPE }
      else { const gz = TOP_AMPS / ZENER_SLOPE; i -= TOP_AMPS + gz * (u - ZENER_TOP); g += gz }
    }
    this.vj = v
    this.g = g
    this.c = i - g * v
    const k = 1 / (1 + g * this.rs)
    this.gs = g * k
    this.i0 = this.c * k
    return i
  }

  /** Move to the answer of the last linear solve (terminal volts v). True if the line already described the part well there. */
  move(v: number): boolean {
    const i = this.gs * v + this.i0
    const want = v - i * this.rs
    const old = this.vj
    if (Math.abs(want - old) < 5e-5) return true
    let v1 = climb(want, old, this.crit, this.nvt)
    if (this.vz > 0) {
      // Never jump between conducting forwards and backwards without looking at the middle
      const back = -this.vz - ZENER_CRIT / 2
      if ((old > this.crit / 2 && want < back) || (old < back && want > this.crit / 2)) v1 = -this.vz / 2
      else {
        const u = -want - this.vz, limited = climb(u, -old - this.vz, ZENER_CRIT, ZENER_SLOPE)
        if (limited !== u) v1 = -this.vz - limited
      }
    }
    // Going down, trust the current: following the line would only drop one step (nvt) at a time
    if (v1 === want && want < old && want > 0 && i > 0) v1 = Math.min(want, this.nvt * Math.log(1 + i / this.is))
    const now = this.draw(v1)
    return v1 === want && Math.abs(now - i) <= 1e-7 * Math.abs(now) + 1e-15
  }
}

const ZENER_TOP = ZENER_SLOPE * Math.log(TOP_AMPS / ZENER_AMPS)
const ZENER_CRIT = ZENER_SLOPE * Math.log(ZENER_SLOPE / (1.4 * ZENER_AMPS))

/** Going up an exponential, step by the current the straight line predicted, not by its voltage */
function climb(want: number, old: number, crit: number, nvt: number): number {
  if (want <= crit || want <= old) return want
  if (old < crit - 1e-9) return crit
  return old + nvt * Math.log(1 + (want - old) / nvt)
}

/** MOSFET channel for vds >= 0: square law in series with r. out = [current, slope by vds, slope by vgs] */
export function channel(vov: number, vds: number, k: number, r: number): void {
  if (vov <= 0) { out[0] = out[1] = out[2] = 0; return }
  const rk = r * k
  const a = 1 + rk * vov
  let i: number, gd: number, gm: number
  if (vds >= vov + 0.5 * rk * vov * vov) { i = 0.5 * k * vov * vov; gd = 0; gm = k * vov }
  else {
    const x = 2 * vds / (a + Math.sqrt(a * a - 2 * rk * vds))
    const gi = k * (vov - x)
    const s = 1 / (1 + gi * r)
    i = k * (vov - 0.5 * x) * x; gd = gi * s; gm = k * x * s
  }
  const rise = 1 + LAMBDA * vds
  out[0] = i * rise; out[1] = gd * rise + i * LAMBDA; out[2] = gm * rise
}
