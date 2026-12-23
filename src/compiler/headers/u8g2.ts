// The U8g2 and U8x8 screen libraries, for the OLED on every board. Written for Banao with the names people know; the letters are Banao's own.
import { FONT } from '../../parts/letters.ts'

interface Letter { high: number; wide: number; step: number }
/** Size of the letters, read from the name of a font. All fonts share one shape here, so only the size follows the real font. */
export function sizeOf(font: string): Letter {
  const cell = /(\d+)x(\d+)/.exec(font), n = +(/\d+/.exec(font.replace(/^u8g2_font_/, '').replace(/^(?:t0_|7segments_)/i, ''))?.[0] ?? (/unifont/.test(font) ? 10 : 8))
  if (cell) { const h = +cell[2], step = Math.max(6, +cell[1]); return { high: Math.min(63, Math.max(7, Math.round(h * 0.66))), wide: step < 8 ? 5 : step - 2, step } }
  const high = Math.min(63, /profont|unifont/.test(font) && n > 10 ? Math.round(n * 0.65) : n)
  if (high < 10) return { high: 7, wide: 5, step: 6 }
  const step = Math.round(high * (/logisoso|7seg/i.test(font) ? 0.6 : 0.72)); return { high, wide: step - Math.max(1, Math.round(high / 9)), step }
}
const fonts = (code: string) => [...new Set(code.match(/\bu8g2_font_\w+/g) ?? [])].map(f => { const s = sizeOf(f); return `static const uint8_t ${f}[] PROGMEM = {${s.high},${s.wide},${s.step}};` }).join('\n')
const TILE_FONTS = (code: string) => [...new Set(code.match(/\bu8x8_font_\w+/g) ?? [])].map(f => `static const uint8_t ${f}[] PROGMEM = {1};`).join('\n')

const WIRE = `#pragma once
#include <Arduino.h>
#include <Wire.h>
#define U8X8_PIN_NONE 255
#define U8G2_WITH_CLIPPING
#ifndef U8X8_PROGMEM
#define U8X8_PROGMEM PROGMEM
#define U8G2_FONT_SECTION(n)
#endif
#define u8x8_pgm_read(p) pgm_read_byte(p)
typedef uint16_t u8g2_uint_t; typedef int16_t u8g2_int_t;
static const uint8_t bzTall[] PROGMEM = {${FONT.match(/../g)!.map(h => parseInt(h, 16)).join()}};
/** One of the 5 columns of a letter, lowest bit at the top */
static uint8_t bzColumn(uint16_t ch, uint8_t i) { if (ch == 176) return i == 1 || i == 3 ? 7 : i == 2 ? 5 : 0; return ch >= 32 && ch < 127 ? pgm_read_byte(bzTall + (ch - 32) * 5 + i) : 0; }
/** The chip of the screen, SSD1306, over SDA and SCL */
class BzScreen {
protected:
  uint8_t addr, tall; uint32_t speed;
  void order(uint8_t c) { Wire.beginTransmission(addr); Wire.write((uint8_t)0); Wire.write(c); Wire.endTransmission(); }
  void start() {
    Wire.begin(); Wire.setClock(speed);
    const uint8_t all[] = { 0xAE, 0xD5, 0x80, 0xA8, (uint8_t)(tall - 1), 0xD3, 0, 0x40, 0x8D, 0x14, 0x20, 0, 0xA1, 0xC8, 0xDA, (uint8_t)(tall == 64 ? 0x12 : 2), 0x81, 0xCF, 0xD9, 0xF1, 0xDB, 0x40, 0xA4, 0xA6, 0x2E };
    for (uint8_t i = 0; i < sizeof all; i++) order(all[i]);
  }
  void place(uint8_t row, uint8_t rows, uint8_t col, uint8_t cols) { order(0x22); order(row); order(row + rows - 1); order(0x21); order(col); order(col + cols - 1); }
  void send(const uint8_t *p, uint16_t n) { while (n) { Wire.beginTransmission(addr); Wire.write((uint8_t)0x40); for (uint8_t k = 0; k < 31 && n; k++, n--) Wire.write(p ? *p++ : (uint8_t)0); Wire.endTransmission(); } }
public:
  BzScreen(uint8_t h) : addr(0x3C), tall(h), speed(400000UL) {}
  void setI2CAddress(uint8_t a) { addr = a >> 1; } void setBusClock(uint32_t c) { speed = c; }
  void setPowerSave(uint8_t on) { order(on ? 0xAE : 0xAF); } void setContrast(uint8_t v) { order(0x81); order(v); }
  void setFlipMode(uint8_t f) { order(f ? 0xA0 : 0xA1); order(f ? 0xC0 : 0xC8); }
  void clearDisplay() { place(0, tall / 8, 0, 128); send(0, 16 * (uint16_t)tall); }
};
`

const PRINT = `#ifdef BANAO_ESP
  template <class... A> size_t printf(const char *f, A... a) { BzArg v[] = {BzArg(a)..., BzArg(0L)}; bzFormat(*this, f, v, sizeof...(a)); return 0; }
#endif
  using Print::write; size_t write(int c) { return write((uint8_t)c); } size_t write(long c) { return write((uint8_t)c); }`

const U8G2 = (code: string) => `#pragma once
#include <bz_screen.h>
enum BzTurn { U8G2_R0, U8G2_R1, U8G2_R2, U8G2_R3, U8G2_MIRROR, U8G2_MIRROR_VERTICAL }; typedef BzTurn u8g2_cb_t;
#define U8G2_DRAW_UPPER_RIGHT 1
#define U8G2_DRAW_UPPER_LEFT 2
#define U8G2_DRAW_LOWER_LEFT 4
#define U8G2_DRAW_LOWER_RIGHT 8
#define U8G2_DRAW_ALL 15
${fonts(code)}
class U8G2 : public Print, public BzScreen {
  uint8_t *buf, pages, page, turn, ink, solid, solidBits, way, spot, half, utf; uint8_t high, wide, step; bool wipe;
  uint16_t tx, ty; uint8_t more; uint16_t sign;
  /** A dot in the picture as it is stored. Only the part of the screen in the buffer is kept. */
  void dot(int16_t x, int16_t y, uint8_t c) {
    int16_t t; switch (turn) { case 1: t = x; x = 127 - y; y = t; break; case 2: x = 127 - x; y = tall - 1 - y; break; case 3: t = x; x = y; y = tall - 1 - t; break; case 4: x = 127 - x; break; case 5: y = tall - 1 - y; }
    if (x < 0 || x > 127) return; y -= page * 8; if (y < 0 || y >= pages * 8) return;
    uint8_t *p = buf + (y >> 3) * 128 + x, b = 1 << (y & 7); if (c == 1) *p |= b; else if (c) *p ^= b; else *p &= ~b;
  }
  /** Nothing of this box can be in the buffer */
  bool away(int16_t y, int16_t h) { return !(turn & 1) && turn < 4 && (turn == 2 ? tall - y <= page * 8 || tall - y - h >= (page + pages) * 8 : y >= (page + pages) * 8 || y + h <= page * 8); }
  void row(int16_t x, int16_t y, int16_t w) { if (!away(y, 1)) while (w-- > 0) dot(x++, y, ink); }
  void col(int16_t x, int16_t y, int16_t h) { while (h-- > 0) dot(x, y++, ink); }
  void parts(int16_t x, int16_t y, int16_t a, int16_t b, uint8_t o, bool full) {
    if (full) { if (o & 1) col(x + a, y - b, b + 1); if (o & 2) col(x - a, y - b, b + 1); if (o & 8) col(x + a, y, b + 1); if (o & 4) col(x - a, y, b + 1); }
    else { if (o & 1) dot(x + a, y - b, ink); if (o & 2) dot(x - a, y - b, ink); if (o & 8) dot(x + a, y + b, ink); if (o & 4) dot(x - a, y + b, ink); }
  }
  void curve(int16_t x, int16_t y, int16_t r, uint8_t o, bool full) {
    if (away(y - r, 2 * r + 1)) return;
    int16_t f = 1 - r, dx = 1, dy = -2 * r, a = 0, b = r;
    for (;;) { parts(x, y, a, b, o, full); parts(x, y, b, a, o, full); if (a >= b) return; if (f >= 0) { b--; dy += 2; f += dy; } a++; dx += 2; f += dx; }
  }
  void oval(int16_t x, int16_t y, int16_t rx, int16_t ry, uint8_t o, bool full) {
    if (away(y - ry, 2 * ry + 1)) return;
    int16_t b = ry, last = ry; int32_t all = (int32_t)rx * rx * ry * ry;
    for (int16_t a = 0; a <= rx; a++) {
      while (b > 0 && (int32_t)a * a * ry * ry + (int32_t)b * b * rx * rx > all) b--;
      if (full) parts(x, y, a, b, o, true); else for (int16_t k = b; k <= last; k++) if (k == b || k < last) parts(x, y, a, k, o, false);
      last = b;
    }
  }
  int16_t letter(int16_t x, int16_t y, uint16_t ch) {
    y += spot == 1 ? high : spot == 2 ? high / 2 : spot == 3 ? -(high / 4) : 0;
    if (way || !away(y - high, high + 1)) for (uint8_t i = 0; i < step; i++) {
      uint8_t v = i < wide ? bzColumn(ch, i * 5 / wide) : 0; if (!v && !solid) continue;
      for (uint8_t j = 0; j < high; j++) {
        bool on = v >> (j * 7 / high) & 1; if (!on && !solid) continue;
        int16_t p = i, q = (int16_t)j - high, t; if (way == 1) { t = p; p = -q; q = t; } else if (way == 2) { p = -p; q = -q; } else if (way == 3) { t = p; p = q; q = -t; }
        dot(x + p, y + q, on ? ink : !ink);
      }
    }
    return step;
  }
  void go(int16_t &x, int16_t &y) { if (way == 0) x += step; else if (way == 1) y += step; else if (way == 2) x -= step; else y -= step; }
  static uint16_t next(const char *&t) { uint8_t c = *t++; if (c < 0x80) return c; uint16_t u = c & (c < 0xE0 ? 0x1F : 0x0F); while ((*t & 0xC0) == 0x80) u = u << 6 | (*t++ & 0x3F); return u; }
  uint16_t line(int16_t x, int16_t y, const char *t, bool wide_) { uint16_t w = 0; while (*t) { uint16_t c = wide_ ? next(t) : (uint8_t)*t++; letter(x, y, c); go(x, y); w += step; } return w; }
  void flush() { Wire.setClock(speed); place(page, pages, 0, 128); send(buf, pages * 128); }
protected:
  U8G2(uint8_t h, uint8_t *b, uint8_t p, BzTurn r) : BzScreen(h), buf(b), pages(p), page(0), turn(r), ink(1), solid(1), solidBits(1), way(0), spot(0), half(0), utf(0), high(7), wide(5), step(6), wipe(true), tx(0), ty(0), more(0), sign(0) {}
public:
  bool begin() { initDisplay(); clearDisplay(); setPowerSave(0); clearBuffer(); return true; }
  void initDisplay() { start(); }
  void clear() { home(); clearDisplay(); clearBuffer(); } void home() { tx = ty = 0; }
  void clearBuffer() { memset(buf, 0, pages * 128); } void sendBuffer() { flush(); }
  void updateDisplay() { flush(); }
  void updateDisplayArea(uint8_t x, uint8_t y, uint8_t w, uint8_t h) { Wire.setClock(speed); for (uint8_t i = 0; i < h; i++) { place(y + i, 1, x * 8, w * 8); send(buf + (y + i) * 128 + x * 8, w * 8); } }
  void firstPage() { if (wipe) clearBuffer(); page = 0; }
  uint8_t nextPage() { flush(); page += pages; if (page * 8 >= tall) { page = 0; return 0; } if (wipe) clearBuffer(); return 1; }
  void setAutoPageClear(uint8_t m) { wipe = m; }
  uint8_t *getBufferPtr() { return buf; } uint8_t getBufferTileHeight() { return pages; } uint8_t getBufferTileWidth() { return 16; } uint8_t getBufferCurrTileRow() { return page; } void setBufferCurrTileRow(uint8_t r) { page = r; }
  u8g2_uint_t getDisplayWidth() { return turn & 1 && turn < 4 ? tall : 128; } u8g2_uint_t getDisplayHeight() { return turn & 1 && turn < 4 ? 128 : tall; } u8g2_uint_t getWidth() { return getDisplayWidth(); } u8g2_uint_t getHeight() { return getDisplayHeight(); }
  void setDisplayRotation(BzTurn r) { turn = r; }
  void setDrawColor(uint8_t c) { ink = c > 2 ? 1 : c; } uint8_t getDrawColor() { return ink; }
  void setFont(const uint8_t *f) { high = pgm_read_byte(f); wide = pgm_read_byte(f + 1); step = pgm_read_byte(f + 2); }
  void setFontMode(uint8_t clearBack) { solid = !clearBack; } void setBitmapMode(uint8_t clearBack) { solidBits = !clearBack; }
  void setFontDirection(uint8_t d) { way = d & 3; }
  void setFontPosBaseline() { spot = 0; } void setFontPosTop() { spot = 1; } void setFontPosCenter() { spot = 2; } void setFontPosBottom() { spot = 3; }
  void setFontRefHeightText() {} void setFontRefHeightExtendedText() {} void setFontRefHeightAll() {}
  int8_t getAscent() { return high; } int8_t getDescent() { return -(high / 4); } int8_t getFontAscent() { return high; } int8_t getFontDescent() { return -(high / 4); }
  int8_t getMaxCharHeight() { return high + high / 4; } int8_t getMaxCharWidth() { return step; }
  u8g2_uint_t getStrWidth(const char *t) { return strlen(t) * step; } u8g2_uint_t getUTF8Width(const char *t) { uint16_t w = 0; while (*t) { next(t); w += step; } return w; }
  u8g2_uint_t drawStr(int16_t x, int16_t y, const char *t) { return line(x, y, t, false); } u8g2_uint_t drawUTF8(int16_t x, int16_t y, const char *t) { return line(x, y, t, true); }
  u8g2_uint_t drawGlyph(int16_t x, int16_t y, uint16_t c) { return letter(x, y, c); }
  void setCursor(int16_t x, int16_t y) { tx = x; ty = y; } u8g2_uint_t getCursorX() { return tx; } u8g2_uint_t getCursorY() { return ty; }
  void enableUTF8Print() { utf = 1; } void disableUTF8Print() { utf = 0; }
  void drawPixel(int16_t x, int16_t y) { dot(x, y, ink); }
  void drawHLine(int16_t x, int16_t y, int16_t w) { row(x, y, w); } void drawVLine(int16_t x, int16_t y, int16_t h) { col(x, y, h); }
  void drawBox(int16_t x, int16_t y, int16_t w, int16_t h) { while (h-- > 0) row(x, y++, w); }
  void drawFrame(int16_t x, int16_t y, int16_t w, int16_t h) { row(x, y, w); if (h > 1) row(x, y + h - 1, w); col(x, y + 1, h - 2); if (w > 1) col(x + w - 1, y + 1, h - 2); }
  void drawRBox(int16_t x, int16_t y, int16_t w, int16_t h, int16_t r) {
    if (away(y, h)) return; drawBox(x, y + r, w, h - 2 * r); drawBox(x + r, y, w - 2 * r, r); drawBox(x + r, y + h - r, w - 2 * r, r);
    int16_t a = x + r - 1, b = x + w - r, c = y + r - 1, d = y + h - r; if (r > 0) { curve(a, c, r - 1, 2, true); curve(b, c, r - 1, 1, true); curve(a, d, r - 1, 4, true); curve(b, d, r - 1, 8, true); }
  }
  void drawRFrame(int16_t x, int16_t y, int16_t w, int16_t h, int16_t r) {
    if (away(y, h)) return; row(x + r, y, w - 2 * r); row(x + r, y + h - 1, w - 2 * r); col(x, y + r, h - 2 * r); col(x + w - 1, y + r, h - 2 * r);
    curve(x + r, y + r, r, 2, false); curve(x + w - r - 1, y + r, r, 1, false); curve(x + r, y + h - r - 1, r, 4, false); curve(x + w - r - 1, y + h - r - 1, r, 8, false);
  }
  void drawLine(int16_t x0, int16_t y0, int16_t x1, int16_t y1) {
    int16_t dx = abs(x1 - x0), dy = -abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, e = dx + dy, t;
    for (;;) { dot(x0, y0, ink); if (x0 == x1 && y0 == y1) return; t = 2 * e; if (t >= dy) { e += dy; x0 += sx; } if (t <= dx) { e += dx; y0 += sy; } }
  }
  void drawCircle(int16_t x, int16_t y, int16_t r, uint8_t o = U8G2_DRAW_ALL) { curve(x, y, r, o, false); } void drawDisc(int16_t x, int16_t y, int16_t r, uint8_t o = U8G2_DRAW_ALL) { curve(x, y, r, o, true); }
  void drawEllipse(int16_t x, int16_t y, int16_t a, int16_t b, uint8_t o = U8G2_DRAW_ALL) { oval(x, y, a, b, o, false); } void drawFilledEllipse(int16_t x, int16_t y, int16_t a, int16_t b, uint8_t o = U8G2_DRAW_ALL) { oval(x, y, a, b, o, true); }
  void drawTriangle(int16_t x0, int16_t y0, int16_t x1, int16_t y1, int16_t x2, int16_t y2) {
    int16_t t; if (y0 > y1) { t = x0; x0 = x1; x1 = t; t = y0; y0 = y1; y1 = t; } if (y1 > y2) { t = x1; x1 = x2; x2 = t; t = y1; y1 = y2; y2 = t; } if (y0 > y1) { t = x0; x0 = x1; x1 = t; t = y0; y0 = y1; y1 = t; }
    for (int16_t y = y0; y <= y2; y++) {
      int16_t a = y2 == y0 ? x0 : x0 + (int32_t)(x2 - x0) * (y - y0) / (y2 - y0), b = y < y1 ? x0 + (int32_t)(x1 - x0) * (y - y0) / (y1 - y0) : y2 == y1 ? x1 : x1 + (int32_t)(x2 - x1) * (y - y1) / (y2 - y1);
      if (y0 == y2) { a = min(x0, min(x1, x2)); b = max(x0, max(x1, x2)); } if (a > b) { t = a; a = b; b = t; } row(a, y, b - a + 1);
    }
  }
private:
  void bits(int16_t x, int16_t y, int16_t w, int16_t h, const uint8_t *p, bool flash, bool left) {
    for (int16_t j = 0; j < h; j++, p += (w + 7) / 8) if (!away(y + j, 1)) for (int16_t i = 0; i < w; i++) { uint8_t v = flash ? pgm_read_byte(p + i / 8) : p[i / 8]; if (v & (left ? 0x80 >> (i & 7) : 1 << (i & 7))) dot(x + i, y + j, ink); else if (solidBits) dot(x + i, y + j, !ink); }
  }
public:
  void drawXBM(int16_t x, int16_t y, int16_t w, int16_t h, const uint8_t *p) { bits(x, y, w, h, p, false, false); } void drawXBMP(int16_t x, int16_t y, int16_t w, int16_t h, const uint8_t *p) { bits(x, y, w, h, p, true, false); }
  void drawBitmap(int16_t x, int16_t y, int16_t bytes, int16_t h, const uint8_t *p) { bits(x, y, bytes * 8, h, p, true, true); }
  size_t write(uint8_t c) {
    uint16_t u = c; if (utf && c >= 0x80) { if ((c & 0xC0) == 0x80) { sign = sign << 6 | (c & 0x3F); if (--more) return 1; u = sign; } else { more = c < 0xE0 ? 1 : c < 0xF0 ? 2 : 3; sign = c & (c < 0xE0 ? 0x1F : 0x0F); return 1; } }
    int16_t x = tx, y = ty; letter(x, y, u); go(x, y); tx = x; ty = y; return 1;
  }
  ${PRINT}
};
template <uint8_t H, uint8_t P> class BzU8g2 : public U8G2 { uint8_t room[128 * P]; public: BzU8g2(BzTurn r = U8G2_R0, uint8_t = 255, uint8_t = 255, uint8_t = 255) : U8G2(H, room, P, r) {} };
${['64_NONAME', '64_VCOMH0', '64_ALT0', '32_UNIVISION'].flatMap(k => [['1', 1], ['2', 2], ['F', parseInt(k) / 8]].map(([n, p]) => `typedef BzU8g2<${parseInt(k)}, ${p}> U8G2_SSD1306_128X${k}_${n}_HW_I2C;`)).join('\n')}
`

const U8X8 = (code: string) => `#pragma once
#include <bz_screen.h>
${TILE_FONTS(code)}
/** Only text, in 16 columns, and no memory for a picture */
class U8X8 : public Print, public BzScreen {
  uint8_t tx, ty; bool dark;
  void cell(uint8_t x, uint8_t y, uint8_t c, uint8_t s) {
    if (x > 15 || y >= tall / 8) return; uint8_t all[32];
    for (uint8_t k = 0; k < s; k++) {
      for (uint8_t i = 0; i < 8 * s; i++) {
        uint8_t n = i / s, v = n > 0 && n < 6 ? bzColumn(c, n - 1) : 0;
        if (s == 2) { uint8_t w = 0; for (uint8_t b = 0; b < 4; b++) if (v >> (b + 4 * k) & 1) w |= 3 << (2 * b); v = w; }
        all[i] = dark ? ~v : v;
      }
      place(y + k, 1, x * 8, 8 * s); send(all, 8 * s);
    }
  }
protected:
  U8X8(uint8_t h) : BzScreen(h), tx(0), ty(0), dark(false) {}
public:
  bool begin() { start(); clearDisplay(); setPowerSave(0); return true; }
  void setFont(const uint8_t *) {} void setInverseFont(uint8_t v) { dark = v; }
  void clear() { clearDisplay(); tx = ty = 0; } void home() { tx = ty = 0; } void clearLine(uint8_t y) { place(y, 1, 0, 128); send(0, 128); }
  uint8_t getCols() { return 16; } uint8_t getRows() { return tall / 8; }
  void drawGlyph(uint8_t x, uint8_t y, uint8_t c) { cell(x, y, c, 1); } void draw2x2Glyph(uint8_t x, uint8_t y, uint8_t c) { cell(x, y, c, 2); }
  void drawString(uint8_t x, uint8_t y, const char *t) { while (*t) cell(x++, y, *t++, 1); } void draw2x2String(uint8_t x, uint8_t y, const char *t) { for (; *t; x += 2) cell(x, y, *t++, 2); }
  void drawTile(uint8_t x, uint8_t y, uint8_t n, uint8_t *p) { place(y, 1, x * 8, n * 8); send(p, n * 8); }
  void setCursor(uint8_t x, uint8_t y) { tx = x; ty = y; } void refreshDisplay() {}
  size_t write(uint8_t c) { if (c == '\\n') { tx = 0; ty++; } else if (c != '\\r') cell(tx++, ty, c, 1); return 1; }
  ${PRINT}
};
template <uint8_t H> class BzU8x8 : public U8X8 { public: BzU8x8(uint8_t = 255, uint8_t = 255, uint8_t = 255) : U8X8(H) {} };
typedef BzU8x8<64> U8X8_SSD1306_128X64_NONAME_HW_I2C; typedef BzU8x8<64> U8X8_SSD1306_128X64_VCOMH0_HW_I2C; typedef BzU8x8<64> U8X8_SSD1306_128X64_ALT0_HW_I2C; typedef BzU8x8<32> U8X8_SSD1306_128X32_UNIVISION_HW_I2C;
`
export const u8g2Headers = (code: string): Record<string, string> => !/U8[gx][28]lib/i.test(code) ? {} : { 'bz_screen.h': WIRE, 'U8g2lib.h': U8G2(code).replace('#include <bz_screen.h>', '#include <bz_screen.h>\n#include <U8x8lib.h>'), 'U8x8lib.h': U8X8(code) }
