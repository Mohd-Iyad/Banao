import type { MakeModel } from './types'
import { capacitor, diode, ecap, inductor, resistor, zener } from './basic'
import { lcd16, lcd1602, oled, sevenseg } from './displays'
import { gas, lm35, pir, soil } from './detectors'
import { l298n } from './driver'
import { esp } from './esp'
import { pcf8574 } from './expander'
import { bluetooth, stepper } from './gadgets'
import { fourdigit, joystick, rtc, tilt } from './gear'
import { gates } from './gates'
import { button, potentiometer, slideSwitch } from './inputs'
import { keypad, remote } from './keys'
import { led, ledbar, rgbled } from './lights'
import { cd4017, cd4511, hc161, hc283, hc73, hc74 } from './logic'
import { clock, hilo, switches8 } from './logic-inputs'
import { matrix, neopixel } from './more-lights'
import { buzzer, motor, servo } from './movement'
import { battery9v, supply } from './power'
import { lm317, reg7805 } from './regulators'
import { siggen } from './siggen'
import { encoder, flame, rain, sound, touch } from './module-sensors'
import { dht11, dht22, hcsr04, ir, ldr } from './sensors'
import { rfid } from './rfid'
import { sdcard } from './sdcard'
import { hc595 } from './shift'
import { nmos, npn, opamp, pmos, pnp, relay } from './switching'
import { wordgen } from './wordgen'
import { timer555 } from './timer555'
import { avrBoard } from './uno'

/** How each kind of part behaves in the circuit. A breadboard only joins holes, so it has no model. */
export const MODELS: Record<string, MakeModel> = {
  uno: avrBoard('uno'), nano: avrBoard('nano'), mega: avrBoard('mega'), led, rgbled, resistor, diode, capacitor, ecap, inductor, button, potentiometer, ldr, ir, hcsr04, dht11,
  buzzer, servo, motor, battery9v, supply, siggen, wordgen, npn, pnp, nmos, pmos, opamp, relay,
  esp32: esp('esp32'), esp8266: esp('esp8266'), lcd1602, oled, sevenseg, switch: slideSwitch, pir, soil, gas, lm35, l298n,
  keypad, remote, lcd16, neopixel, matrix, stepper, bluetooth, joystick, fourdigit, rtc, rfid, tilt, hc595, sdcard, encoder, dht22, touch, sound, flame, rain,
  ledbar, pcf8574, hilo, switches8, clock, hc74, hc73, hc161, cd4017, cd4511, hc283,
  zener, timer555, reg7805, lm317, ...gates,
}
