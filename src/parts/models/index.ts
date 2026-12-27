import type { MakeModel } from './types'
import { capacitor, diode, ecap, inductor, resistor, zener } from './basic'
import { lcd16, lcd1602, lcd2004, nokia, oled, sevenseg } from './displays'
import { gas, lm35, pir, soil } from './detectors'
import { ads1115, pca9685 } from './bus-boards'
import { l293d, l298n } from './driver'
import { esp } from './esp'
import { pcf8574 } from './expander'
import { bluetooth, stepper } from './gadgets'
import { fourdigit, joystick, rtc, tilt } from './gear'
import { gates } from './gates'
import { gps } from './gps'
import { button, dip, potentiometer, slideSwitch } from './inputs'
import { keypad, remote } from './keys'
import { led, ledbar, rgbled } from './lights'
import { cd4017, cd4511, hc161, hc283, hc73, hc74 } from './logic'
import { clock, hilo, switches8 } from './logic-inputs'
import { bme280, currentmeter, force, lightmeter, loadcell, magnet, pulse, thermistor, vibration, water } from './measuring'
import { matrix, neopixel, neoring } from './more-lights'
import { buzzer, motor, servo, speaker } from './movement'
import { ds18b20 } from './one-wire'
import { battery9v, supply } from './power'
import { lm317, reg7805 } from './regulators'
import { siggen } from './siggen'
import { encoder, flame, rain, sound, touch } from './module-sensors'
import { dht11, dht22, hcsr04, ir, ldr } from './sensors'
import { rfid } from './rfid'
import { sdcard } from './sdcard'
import { hc165, hc595 } from './shift'
import { a4988, nema } from './step-driver'
import { nmos, npn, opamp, pmos, pnp, relay } from './switching'
import { wordgen } from './wordgen'
import { timer555 } from './timer555'
import { avrBoard } from './uno'

/** How each kind of part behaves in the circuit. A breadboard only joins holes, so it has no model. */
export const MODELS: Record<string, MakeModel> = {
  uno: avrBoard('uno'), nano: avrBoard('nano'), mega: avrBoard('mega'), led, rgbled, resistor, diode, capacitor, ecap, inductor, button, potentiometer, ldr, ir, hcsr04, dht11,
  buzzer, speaker, servo, motor, battery9v, supply, siggen, wordgen, npn, pnp, nmos, pmos, opamp, relay,
  esp32: esp('esp32'), esp8266: esp('esp8266'), esp32s3: esp('esp32s3'), esp32c3: esp('esp32c3'), lcd1602, oled, sevenseg, switch: slideSwitch, pir, soil, gas, lm35, l298n,
  keypad, remote, lcd16, neopixel, matrix, stepper, bluetooth, joystick, fourdigit, rtc, rfid, tilt, hc595, sdcard, encoder, dht22, touch, sound, flame, rain,
  ledbar, pcf8574, hilo, switches8, clock, hc74, hc73, hc161, cd4017, cd4511, hc283,
  zener, timer555, reg7805, lm317, ...gates,
  ds18b20, bme280, lightmeter, currentmeter, thermistor, magnet, pulse, water, vibration, force, gps, loadcell, slidepot: potentiometer, dip, lcd2004, neoring,
  nema, a4988, l293d, pca9685, hc165, ads1115, nokia,
}
