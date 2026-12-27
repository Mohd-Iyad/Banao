// Finished projects in Python for the ESP32. tests/python/parts.test.ts proves them.
import { esp, h, led, plug, resistor, stand, type W } from '../lessons/data/helpers'
import type { Part, Project, Ref } from '../model/types'
import type { Example } from './examples'

const e = (pin: string): Ref => `esp:${pin}`
const python = (title: string, code: string, parts: Part[], wires: W[]): Project => ({ ...esp('esp32', title, '', parts, wires), code: [{ name: 'main.py', text: code }] })
const LAMP = (color = 'red') => [resistor('r1', 'h13', 'h18'), led('led1', 'g18', 'g17', color)], LAMP_WIRES: W[] = [[e('GND.2'), h('tn9'), 'black'], [h('tn15'), h('j17')], [e('4'), h('j13'), 'yellow']]

export const PYTHON_EXAMPLES: Example[] = [{
  id: 'python-blink', about: 'The first program in Python: a light that goes on and off.', tryThis: 'Change 0.5 to 0.1 in the code. What does the light do?',
  project: python('Python blink', `from machine import Pin
from time import sleep

led = Pin(4, Pin.OUT)

while True:
    led.on()
    sleep(0.5)
    led.off()
    sleep(0.5)
`, LAMP(), LAMP_WIRES),
}, {
  id: 'python-weather', about: 'Python shows how warm and how damp the air is on a screen.', tryThis: 'Click the sensor and make it warmer.',
  project: python('Python weather screen', `from machine import Pin, I2C
from time import sleep
from dht import DHT11
from i2c_lcd import I2cLcd

i2c = I2C(0, scl=Pin(22), sda=Pin(21))
lcd = I2cLcd(i2c, 0x27, 2, 16)
sensor = DHT11(Pin(4))

while True:
    sensor.measure()
    lcd.move_to(0, 0)
    lcd.putstr("Heat: {} C  ".format(sensor.temperature()))
    lcd.move_to(0, 1)
    lcd.putstr("Damp: {} %  ".format(sensor.humidity()))
    sleep(2)
`, [plug('dht11', 'dht1', ['g14', 'g13', 'g12']), stand('lcd1602', 'lcd1', [35, 6])],
  [[e('3V3'), h('tp8'), 'red'], [e('GND.2'), h('tn9'), 'black'], [h('tp12'), h('j14')], [h('tn10'), h('j12')], [e('4'), h('j13'), 'yellow'],
    [e('GND.1'), 'lcd1:GND', 'black'], [e('VIN'), 'lcd1:VCC', 'red'], [e('21'), 'lcd1:SDA', 'blue'], [e('22'), 'lcd1:SCL', 'green']]),
}, {
  id: 'python-web', about: 'A web page made with Python, with two buttons for an LED.', tryThis: 'When it has joined, open Instruments, Web page, and click Open. Then click On.',
  project: python('Python web page', `import network
import socket
from machine import Pin
from time import sleep

led = Pin(4, Pin.OUT)
PAGE = """<h1>My LED</h1>
<p><a href='/on'>On</a></p>
<p><a href='/off'>Off</a></p>"""

wifi = network.WLAN(network.STA_IF)
wifi.active(True)
# Banao has a practice Wi-Fi. On a real board, write your own here.
wifi.connect("Banao-WiFi", "password")
while not wifi.isconnected():
    sleep(0.1)
print("Open my page: http://" + wifi.ifconfig()[0])

server = socket.socket()
server.bind(("", 80))
server.listen(1)

while True:
    visitor, address = server.accept()
    question = visitor.recv(1024).decode()
    if "GET /on" in question:
        led.on()
    if "GET /off" in question:
        led.off()
    visitor.send("HTTP/1.0 200 OK\\r\\nContent-Type: text/html\\r\\n\\r\\n" + PAGE)
    visitor.close()
`, LAMP('green'), LAMP_WIRES),
}]
