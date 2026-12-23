import { describe, expect, it } from 'vitest'
import { naming, ownNames, suggest, wordAt } from '../../src/code/suggest'
import { WORDS } from '../../src/code/words'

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
  it('wait for three letters', () => { expect(labels('di')).toEqual([]); expect(labels('dig')).toEqual(['digitalWrite', 'digitalRead']) })
  it('correct capitals', () => expect(labels('digitalwri')[0]).toBe('digitalWrite'))
  it('put exact starts first, then words inside names', () => {
    expect(labels('Ser')).toEqual(expect.arrayContaining(['Serial', 'Serial.begin']))
    expect(labels('wri')).toEqual(['digitalWrite', 'analogWrite'])
    expect(labels('println')).toEqual(['Serial.println'])
  })
  it('put own names first', () => { expect(labels('led')).toEqual(['ledPin', 'LED_BUILTIN']); expect(labels('kno')).toEqual(['knobPin']) })
  it('are quiet when the word is finished', () => { expect(labels('delay')).toEqual([]); expect(labels('Serial.print')).toEqual([]) })
  it('know what a servo can do', () => { expect(labels('arm.')).toEqual(['arm.attach', 'arm.write', 'arm.read', 'arm.detach']); expect(labels('what.')).toEqual([]) })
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
  it('is short and plain', () => {
    expect(WORDS.length).toBeGreaterThanOrEqual(60)
    expect(new Set(WORDS.map(x => x.word)).size).toBe(WORDS.length)
    for (const x of WORDS) { expect(x.short.length, x.word).toBeLessThanOrEqual(28); expect(x.help.length, x.word).toBeLessThanOrEqual(110); expect(x.help, x.word).toMatch(/^[^.]*(\d\.\d|\.h>)?[^.]*\.$/) }
  })
})
