// The U8g2 library on the OLED screen: real programs, and the picture they leave on the glass
import { beforeAll, describe, expect, test } from 'vitest'
import type { BoardType } from '../../src/compiler/boards'
import { sizeOf } from '../../src/compiler/headers/u8g2'
import { nodeCompile } from '../../tools/precompile'
import { after, circuit, createWorld } from './kit'

const compile = async (code: string, board: BoardType) => { const r = await nodeCompile(code, board); if (!r.ok) throw Error(JSON.stringify(r.problems)); return r.program }
const BOARDS = [['uno', 'A4', 'A5', '5V'], ['esp32', '21', '22', '3V3'], ['esp8266', 'D2', 'D1', '3V3']] as const
const show = async (code: string, [board, sda, scl, plus]: readonly [BoardType, string, string, string] = BOARDS[0], seconds = 1) => {
  const f = after(createWorld(circuit({ b: board, s: 'oled' }, [`b:${sda} - s:SDA`, `b:${scl} - s:SCL`, `b:${plus} - s:VCC`, 'b:GND.1 - s:GND']), await compile(code, board)), seconds)
  expect(f.faults).toEqual([]); const d = String(f.parts.s.dots); expect(d.length).toBe(1024); return d
}
const lit = (d: string, x: number, y: number) => (d.charCodeAt((y >> 3) * 128 + x) >> (y & 7) & 1) === 1
/** The picture as text, for a part of the screen */
const rows = (d: string, x: number, y: number, w: number, h: number) => Array.from({ length: h }, (_, j) => Array.from({ length: w }, (_, i) => lit(d, x + i, y + j) ? '#' : '.').join(''))
const full = (body: string, turn = 'U8G2_R0') => `#include <U8g2lib.h>\nU8G2_SSD1306_128X64_NONAME_F_HW_I2C u8g2(${turn}, U8X8_PIN_NONE);\nvoid setup() {\n  u8g2.begin();\n  u8g2.clearBuffer();\n${body}  u8g2.sendBuffer();\n}\nvoid loop() {}\n`
const paged = (body: string, kind = '1', turn = 'U8G2_R0') => `#include <U8g2lib.h>\nU8G2_SSD1306_128X64_NONAME_${kind}_HW_I2C u8g2(${turn}, U8X8_PIN_NONE);\nvoid setup() {\n  u8g2.begin();\n  u8g2.firstPage();\n  do {\n${body}  } while (u8g2.nextPage());\n}\nvoid loop() {}\n`
const SCENE = `  u8g2.setFont(u8g2_font_ncenB08_tr);
  u8g2.drawStr(0, 10, "Hi Pip");
  u8g2.drawDisc(30, 34, 9);
  u8g2.drawCircle(60, 34, 9);
  u8g2.drawRBox(76, 24, 24, 20, 5);
  u8g2.drawRFrame(102, 24, 24, 20, 5);
  u8g2.drawTriangle(2, 60, 20, 60, 11, 46);
  u8g2.drawEllipse(45, 55, 12, 6);
  u8g2.drawFilledEllipse(80, 55, 12, 6);
  u8g2.drawLine(100, 63, 127, 46);
  u8g2.drawFrame(0, 20, 16, 12);
  u8g2.setDrawColor(0);
  u8g2.drawBox(27, 31, 6, 6);
  u8g2.setDrawColor(2);
  u8g2.drawBox(84, 28, 8, 30);
  u8g2.setDrawColor(1);
  u8g2.drawHLine(60, 2, 20);
  u8g2.drawVLine(90, 0, 12);
  u8g2.drawPixel(127, 0);
`
beforeAll(async () => { await compile('void setup() {}\nvoid loop() {}\n', 'uno') }, 60_000)

describe('U8g2', () => {
  test('sizes follow the name of the font', () => {
    expect(sizeOf('u8g2_font_ncenB08_tr')).toEqual({ high: 7, wide: 5, step: 6 })
    expect(sizeOf('u8g2_font_logisoso32_tf').high).toBe(32); expect(sizeOf('u8g2_font_ncenB14_tr').high).toBe(14)
    expect(sizeOf('u8g2_font_6x10_tf')).toMatchObject({ high: 7, step: 6 }); expect(sizeOf('u8g2_font_10x20_tf')).toMatchObject({ high: 13, step: 10 })
  })
  test.each(BOARDS)('text stands on its line, and shapes are where they should be, on %s', async (...b) => {
    const d = await show(full(SCENE), b as never)
    expect(rows(d, 0, 2, 6, 9)).toEqual(['......', '#...#.', '#...#.', '#...#.', '#####.', '#...#.', '#...#.', '#...#.', '......'])
    expect([lit(d, 30, 25), lit(d, 30, 43), lit(d, 30, 24), lit(d, 28, 32), lit(d, 60, 34), lit(d, 69, 34), lit(d, 88, 30), lit(d, 78, 34), lit(d, 127, 0), lit(d, 90, 11), lit(d, 90, 12), lit(d, 79, 2), lit(d, 80, 2)]).toEqual([true, true, false, false, false, true, false, true, true, true, false, true, false])
    expect([lit(d, 33, 55), lit(d, 45, 49), lit(d, 45, 55), lit(d, 70, 55), lit(d, 11, 47), lit(d, 11, 59), lit(d, 2, 47)]).toEqual([true, true, false, true, true, true, false])
  })
  test('page by page gives the same picture, also turned', async () => {
    for (const turn of ['U8G2_R0', 'U8G2_R1', 'U8G2_R2', 'U8G2_R3', 'U8G2_MIRROR']) {
      const whole = await show(full(SCENE, turn)); expect(await show(paged(SCENE, '1', turn)), turn).toBe(whole); expect(await show(paged(SCENE, '2', turn)), turn).toBe(whole)
    }
  }, 60_000)
  test('turned, mirrored, big, and with the top as the line', async () => {
    const one = '  u8g2.drawPixel(1, 2);\n'
    for (const [turn, x, y] of [['U8G2_R1', 125, 1], ['U8G2_R2', 126, 61], ['U8G2_R3', 2, 62], ['U8G2_MIRROR', 126, 2]] as const) { const d = await show(full(one, turn)); expect([...d].filter(c => c !== '\u0100').length).toBe(1); expect(lit(d, x, y), turn).toBe(true) }
    const d = await show(full('  u8g2.setFont(u8g2_font_logisoso32_tn);\n  u8g2.setFontPosTop();\n  u8g2.setCursor(0, 0);\n  u8g2.print(1);\n'))
    expect(rows(d, 0, 0, 24, 32).filter(r => r.includes('#')).length).toBe(32); expect(rows(d, 0, 32, 24, 8).join('')).not.toContain('#')
  }, 60_000)
  test('pictures, signs of UTF-8 and printed numbers', async () => {
    const d = await show(full('  static const unsigned char face[] U8X8_PROGMEM = {0x81, 0x01, 0x42, 0x00};\n  u8g2.drawXBMP(20, 20, 9, 2, face);\n  static const uint8_t left[] PROGMEM = {0x81};\n  u8g2.drawBitmap(40, 20, 1, 1, left);\n  u8g2.setFont(u8g2_font_6x10_tf);\n  u8g2.enableUTF8Print();\n  u8g2.setCursor(0, 7);\n  u8g2.print("\u00b0");\n  u8g2.print(25.5, 1);\n').replace('static const unsigned char face', 'static const unsigned char face'))
    expect(rows(d, 20, 20, 10, 2)).toEqual(['#......##.', '.#....#...']); expect(rows(d, 40, 20, 8, 1)).toEqual(['#......#'])
    expect(rows(d, 0, 0, 5, 4)).toEqual(['.###.', '.#.#.', '.###.', '.....']); expect(rows(d, 6, 0, 24, 7).join('')).toContain('#'); expect(rows(d, 30, 0, 20, 7).join('')).not.toContain('#')
  })
  test('U8x8 writes in columns without memory for a picture', async () => {
    const d = await show('#include <U8x8lib.h>\nU8X8_SSD1306_128X64_NONAME_HW_I2C u8x8(U8X8_PIN_NONE);\nvoid setup() {\n  u8x8.begin();\n  u8x8.setFont(u8x8_font_chroma48medium8_r);\n  u8x8.drawString(0, 1, "H");\n  u8x8.draw2x2String(4, 2, "H");\n  u8x8.setCursor(0, 7);\n  u8x8.print(1);\n}\nvoid loop() {}\n')
    expect(rows(d, 0, 8, 8, 7)).toEqual(['.#...#..', '.#...#..', '.#...#..', '.#####..', '.#...#..', '.#...#..', '.#...#..']); expect(rows(d, 32, 16, 16, 2)).toEqual(['..##......##....', '..##......##....']); expect(rows(d, 0, 56, 8, 8).join('')).toContain('#')
  })
  test('a robot face with a servo, and the common include lines, runs on the Uno', async () => {
    const code = `#include <Arduino.h>\n#include <Wire.h>\n#include <U8g2lib.h>\n#include <Servo.h>\n#include <avr/pgmspace.h>\n#define BOT_NAME "Pip"\nU8G2_SSD1306_128X64_NONAME_1_HW_I2C u8g2(U8G2_R0, U8X8_PIN_NONE);\nServo arm;\nconst char hello[] PROGMEM = "Hello";\nint look = 0;\nvoid eye(int x, int open) {\n  if (open > 6) u8g2.drawRBox(x, 32 - open / 2, 22, open, 3);\n  else u8g2.drawBox(x, 31, 22, 3);\n}\nvoid setup() {\n  arm.attach(9);\n  u8g2.begin();\n  u8g2.setFont(u8g2_font_6x12_tf);\n}\nvoid loop() {\n  int open = (millis() / 500) % 2 ? 24 : 2;\n  char line[12];\n  strcpy_P(line, hello);\n  u8g2.firstPage();\n  do {\n    eye(26, open);\n    eye(80, open);\n    u8g2.drawStr((128 - u8g2.getStrWidth(BOT_NAME)) / 2, 62, BOT_NAME);\n    u8g2.setCursor(0, 9);\n    u8g2.print(line);\n  } while (u8g2.nextPage());\n  arm.write(open * 5);\n  delay(20);\n}\n`
    const program = await compile(code, 'uno'); expect(program.ramUsed).toBeLessThan(900); expect(program.flashUsed).toBeLessThan(20_000)
    const w = createWorld(circuit({ b: 'uno', s: 'oled' }, ['b:A4 - s:SDA', 'b:A5 - s:SCL', 'b:5V - s:VCC', 'b:GND.1 - s:GND']), program); let open = 0, shut = 0
    for (let i = 0; i < 20; i++) { const d = String(after(w, 0.1).parts.s.dots); if (d.length === 1024 && lit(d, 36, 31)) lit(d, 36, 24) ? open++ : shut++ }
    expect(open).toBeGreaterThan(3); expect(shut).toBeGreaterThan(3)
  }, 60_000)
})

describe('screens Banao does not have', () => {
  const line = async (l: string) => { const r = await nodeCompile(`#include <U8g2lib.h>\n${l}\nvoid setup() {\n  u8g2.begin();\n}\nvoid loop() {}\n`, 'uno'); return r.ok ? null : r.problems[0] }
  test.each([
    ['U8G2_SH1106_128X64_NONAME_F_HW_I2C u8g2(U8G2_R0, /* reset=*/ U8X8_PIN_NONE);', 'U8G2_SSD1306_128X64_NONAME_F_HW_I2C u8g2(U8G2_R0, U8X8_PIN_NONE);'],
    ['U8G2_SSD1306_128X64_NONAME_1_4W_SW_SPI u8g2(U8G2_R2, 13, 11, 10, 9, 8);', 'U8G2_SSD1306_128X64_NONAME_1_HW_I2C u8g2(U8G2_R2, U8X8_PIN_NONE);'],
    ['U8G2_SSD1306_128X64_NONAME_F_SW_I2C u8g2(U8G2_R0, SCL, SDA, U8X8_PIN_NONE);', 'U8G2_SSD1306_128X64_NONAME_F_HW_I2C u8g2(U8G2_R0, U8X8_PIN_NONE);'],
  ])('%s gets a button that mends it', async (bad, good) => {
    const p = await line(bad); expect(p).toMatchObject({ line: 2, fix: { text: good } }); expect(await line(good)).toBeNull()
  })
  test('fonts with small pictures are named', async () => {
    const r = await nodeCompile(full('  u8g2.setFont(u8g2_font_open_iconic_weather_4x_t);\n'), 'uno'); expect(r.ok ? '' : r.problems[0].title).toContain('small pictures')
  })
})
