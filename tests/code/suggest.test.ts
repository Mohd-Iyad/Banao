import { describe, expect, it } from 'vitest'
import { naming, ownNames, suggest, wordAt } from '../../src/code/suggest'
import { WORDS, wordsOf } from '../../src/code/words'

const CODE = `#include <Servo.h>
#define BUZZER 8
const int ledPin = 9, knobPin = A0; // int hidden = 1;
Servo arm;
DHT dht(2, DHT11);
unsigned long lastTime = 0;
int levels[4];

void blinkTwice(int howMany, float speed) {
  for (int i = 0; i < 2; i++) digitalWrite(ledPin, HIGH);
}
void setup() { Serial.println("int fake = 3"); }`
const own = ownNames(CODE), labels = (s: string) => suggest(s, own).map(x => x.label)

describe("the student's own names", () => {
  it('finds each one with its line', () => {
    expect(own.map(o => o.name).sort()).toEqual(['BUZZER', 'arm', 'blinkTwice', 'dht', 'howMany', 'i', 'knobPin', 'lastTime', 'ledPin', 'levels', 'speed'])
    expect(own.find(o => o.name === 'blinkTwice')).toEqual({ name: 'blinkTwice', type: 'void', kind: 'function', line: 9 })
    expect(own.find(o => o.name === 'arm')).toMatchObject({ type: 'Servo', kind: 'variable', line: 4 })
  })
})

describe('suggestions', () => {
  it('wait for three letters', () => { expect(labels('di')).toEqual([]); expect(labels('dig')).toEqual(['digitalWrite', 'digitalRead', 'digitalPinToInterrupt']) })
  it('correct capitals', () => expect(labels('digitalwri')[0]).toBe('digitalWrite'))
  it('put exact starts first, then words inside names', () => {
    expect(labels('Ser')).toEqual(expect.arrayContaining(['Serial', 'Serial.begin']))
    expect(labels('wri')).toEqual(['digitalWrite', 'analogWrite', 'FILE_WRITE'])
    expect(labels('println')).toEqual(['Serial.println'])
  })
  it('put own names first', () => { expect(labels('led')).toEqual(['ledPin', 'LED_BUILTIN', 'LedControl', 'FastLED']); expect(labels('kno')).toEqual(['knobPin']) })
  it('are quiet when the word is finished', () => { expect(labels('delay')).toEqual([]); expect(labels('Serial.print')).toEqual([]) })
  it('know what a servo can do', () => { expect(labels('arm.')).toEqual(['arm.attach', 'arm.write', 'arm.read', 'arm.detach']); expect(labels('what.')).toEqual([]) })
  it('know what a screen can do', () => { const mine = ownNames('LiquidCrystal_I2C lcd(0x27, 16, 2);'); expect(suggest('lcd.', mine).map(x => x.label)).toEqual(['lcd.init', 'lcd.backlight', 'lcd.setCursor', 'lcd.print', 'lcd.clear']) })
  it('know the other libraries, and offer what they can do only after a dot', () => {
    const rest = (typed: string, made: string) => suggest(typed, ownNames(made)).map(q => q.label)[0]
    expect(rest('x.beg', 'Adafruit_NeoPixel x(8, 6, 1);')).toBe('x.begin'); expect(rest('x.set', 'Stepper x(2048, 8, 10, 9, 11);')).toBe('x.setSpeed'); expect(rest('x.ava', 'SoftwareSerial x(10, 11);')).toBe('x.available'); expect(rest('x.shut', 'LedControl x = LedControl(12, 11, 10, 1);')).toBe('x.shutdown')
    expect(labels('IrReceiver.de')).toEqual(['IrReceiver.decode']); expect(labels('FastLED.sh')).toEqual(['FastLED.show']); expect(rest('x.moveT', 'AccelStepper x(4, 8, 10, 9, 11);')).toBe('x.moveTo'); expect(labels('getKey')).toEqual([])
  })
  it('know what every U8g2 screen can do', () => { const mine = ownNames('U8G2_SSD1306_128X64_NONAME_F_HW_I2C face(U8G2_R0, U8X8_PIN_NONE);'); expect(suggest('face.', mine).map(x => x.label)).toEqual(['face.clearBuffer', 'face.setFont', 'face.drawStr', 'face.sendBuffer']) })
  it('offer the words of the ESP boards only there', () => {
    const on = (typed: string, board: 'uno' | 'esp32' | 'esp8266') => suggest(typed, [], 6, board).map(x => x.label)
    expect(on('ledcA', 'uno')).toEqual([]); expect(on('ledcA', 'esp8266')).toEqual([]); expect(on('ledc', 'esp32')).toEqual(['ledcAttach', 'ledcWrite', 'LedControl'])
    expect(on('WiFi.', 'esp8266')).toEqual(['WiFi.begin', 'WiFi.status', 'WiFi.localIP', 'WiFi.disconnect']); expect(on('WiFi.', 'uno')).toEqual([])
  })
  it('are few', () => expect(suggest('Ser', own).length).toBeLessThanOrEqual(6))
})

it('knows when a new name is being made', () => {
  expect(naming('  int ')).toBe('int'); expect(naming('const unsigned long ')).toBe('unsigned long'); expect(naming('Servo ')).toBe('Servo'); expect(naming('void f(int a, float ')).toBe('float')
  for (const s of ['  ', 'x = ', 'return ', 'else ', 'digitalWrite(', 'const ']) expect(naming(s), s).toBeNull()
})

describe('help', () => {
  const at = (piece: string, plus = 1) => wordAt(CODE, CODE.indexOf(piece) + plus)?.word.word
  it('knows the word under the cursor', () => {
    expect(at('digitalWrite')).toBe('digitalWrite'); expect(at('HIGH', 4)).toBe('HIGH'); expect(at('Serial.println')).toBe('Serial.println')
    expect(wordAt(CODE + '\narm.write(9);', CODE.length + 6)?.word.word).toBe('Servo.write')
  })
  it('is quiet in quotes, comments and own names', () => { expect(at('int fake')).toBeUndefined(); expect(at('int hidden')).toBeUndefined(); expect(at('ledPin')).toBeUndefined() })
  it('tells the truth about each board', () => {
    const help = (word: string, board: 'uno' | 'esp32' | 'esp8266') => wordAt(word, 1, board)?.word.help
    expect(help('HIGH', 'uno')).toMatch(/ 5 volts/); expect(help('HIGH', 'esp32')).toMatch(/3\.3 volts/)
    expect(help('analogRead', 'uno')).toMatch(/1023 \(5 volts/); expect(help('analogRead', 'esp32')).toMatch(/4095 \(3\.3/); expect(help('analogRead', 'esp8266')).toMatch(/1023 \(3\.3/)
    expect(wordAt('WiFi.begin("a", "b");', 7, 'esp32')?.word.word).toBe('WiFi.begin')
  })
  it('is short and plain', () => {
    expect(WORDS.length).toBeGreaterThanOrEqual(60)
    expect(new Set(WORDS.map(x => x.word)).size).toBe(WORDS.length)
    for (const board of ['esp32', 'esp8266'] as const) expect(new Set(wordsOf(board).map(x => x.word)).size).toBe(wordsOf(board).length)
    for (const x of [...WORDS, ...wordsOf('esp32'), ...wordsOf('esp8266')]) { expect(x.short.length, x.word).toBeLessThanOrEqual(28); expect(x.help.length, x.word).toBeLessThanOrEqual(110); expect(x.help, x.word).toMatch(/^[^.]*(\d\.\d|\.h>|\.status)?[^.]*\.$/) }
  })
})
