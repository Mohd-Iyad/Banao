import type { PartDef } from './def'
import { uno } from './uno'
import { breadboard } from './breadboard'
import { led, rgbled } from './lights'
import { capacitor, diode, ecap, inductor, resistor } from './basic'
import { button, potentiometer } from './inputs'
import { dht11, hcsr04, ir, ldr } from './sensors'
import { buzzer, motor, servo } from './movement'
import { battery9v, supply } from './power'
import { nmos, npn, opamp, pmos, pnp, relay } from './switching'

/** Every kind of part, by type */
export const PARTS: Record<string, PartDef> = {
  uno, breadboard, led, rgbled, resistor, button, potentiometer, ldr, ir, buzzer, servo, hcsr04, dht11,
  battery9v, supply, motor, relay, npn, pnp, nmos, pmos, diode, capacitor, ecap, inductor, opamp,
}
