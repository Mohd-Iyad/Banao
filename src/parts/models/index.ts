import type { MakeModel } from './types'
import { capacitor, diode, ecap, inductor, resistor } from './basic'
import { button, potentiometer } from './inputs'
import { led, rgbled } from './lights'
import { buzzer, motor, servo } from './movement'
import { battery9v, supply } from './power'
import { dht11, hcsr04, ir, ldr } from './sensors'
import { nmos, npn, opamp, pmos, pnp, relay } from './switching'
import { uno } from './uno'

/** How each kind of part behaves in the circuit. A breadboard only joins holes, so it has no model. */
export const MODELS: Record<string, MakeModel> = {
  uno, led, rgbled, resistor, diode, capacitor, ecap, inductor, button, potentiometer, ldr, ir, hcsr04, dht11,
  buzzer, servo, motor, battery9v, supply, npn, pnp, nmos, pmos, opamp, relay,
}
