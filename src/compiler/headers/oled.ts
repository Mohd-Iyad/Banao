// The library for the 0.96 inch OLED screen, for every board. Written for Banao with the names people know from Adafruit_GFX and Adafruit_SSD1306.
import { FONT } from '../../parts/letters.ts'

const GFX = `#pragma once
#include <Arduino.h>
static const uint8_t bzFont[] PROGMEM = {${FONT.match(/../g)!.map(h => parseInt(h, 16)).join()}};
class Adafruit_GFX : public Print {
protected:
  int16_t WIDTH, HEIGHT, _width, _height, cursor_x, cursor_y; uint16_t textcolor, textbgcolor; uint8_t textsize, rotation; bool wrap;
  static void swap(int16_t &a, int16_t &b) { int16_t t = a; a = b; b = t; }
  /** Quarter circles: 1 top left, 2 top right, 4 bottom right, 8 bottom left. The middle is stretched by w and h. */
  void corners(int16_t x, int16_t y, int16_t r, int16_t w, int16_t h, uint16_t c, bool full) {
    int16_t f = 1 - r, dx = 1, dy = -2 * r, a = 0, b = r;
    for (;;) {
      if (full) { row(x - b, y - a, 2 * b + 1 + w, c); if (a || h) row(x - b, y + h + a, 2 * b + 1 + w, c); row(x - a, y - b, 2 * a + 1 + w, c); row(x - a, y + h + b, 2 * a + 1 + w, c); }
      else for (uint8_t k = 0; k < 2; k++) {
        int16_t p = k ? b : a, q = k ? a : b;
        drawPixel(x + w + p, y - q, c); drawPixel(x - p, y - q, c); drawPixel(x + w + p, y + h + q, c); drawPixel(x - p, y + h + q, c);
      }
      if (a >= b) return;
      if (f >= 0) { b--; dy += 2; f += dy; }
      a++; dx += 2; f += dx;
    }
  }
  void row(int16_t x, int16_t y, int16_t w, uint16_t c) { while (w-- > 0) drawPixel(x++, y, c); }
public:
  Adafruit_GFX(int16_t w, int16_t h) : WIDTH(w), HEIGHT(h), _width(w), _height(h), cursor_x(0), cursor_y(0), textcolor(0xFFFF), textbgcolor(0xFFFF), textsize(1), rotation(0), wrap(true) {}
  virtual void drawPixel(int16_t x, int16_t y, uint16_t c) = 0;
  int16_t width() { return _width; } int16_t height() { return _height; }
  int16_t getCursorX() { return cursor_x; } int16_t getCursorY() { return cursor_y; }
  void setCursor(int16_t x, int16_t y) { cursor_x = x; cursor_y = y; }
  void setTextSize(uint8_t s) { textsize = s ? s : 1; }
  void setTextColor(uint16_t c) { textcolor = textbgcolor = c; } void setTextColor(uint16_t c, uint16_t b) { textcolor = c; textbgcolor = b; }
  void setTextWrap(bool w) { wrap = w; }
  void setRotation(uint8_t r) { rotation = r & 3; _width = r & 1 ? HEIGHT : WIDTH; _height = r & 1 ? WIDTH : HEIGHT; }
  void drawFastHLine(int16_t x, int16_t y, int16_t w, uint16_t c) { row(x, y, w, c); }
  void drawFastVLine(int16_t x, int16_t y, int16_t h, uint16_t c) { while (h-- > 0) drawPixel(x, y++, c); }
  void drawLine(int16_t x0, int16_t y0, int16_t x1, int16_t y1, uint16_t c) {
    bool steep = abs(y1 - y0) > abs(x1 - x0); if (steep) { swap(x0, y0); swap(x1, y1); } if (x0 > x1) { swap(x0, x1); swap(y0, y1); }
    int16_t dx = x1 - x0, dy = abs(y1 - y0), e = dx / 2, s = y0 < y1 ? 1 : -1;
    for (; x0 <= x1; x0++) { if (steep) drawPixel(y0, x0, c); else drawPixel(x0, y0, c); e -= dy; if (e < 0) { y0 += s; e += dx; } }
  }
  void drawRect(int16_t x, int16_t y, int16_t w, int16_t h, uint16_t c) { row(x, y, w, c); row(x, y + h - 1, w, c); drawFastVLine(x, y, h, c); drawFastVLine(x + w - 1, y, h, c); }
  void fillRect(int16_t x, int16_t y, int16_t w, int16_t h, uint16_t c) { while (h-- > 0) row(x, y++, w, c); }
  void fillScreen(uint16_t c) { fillRect(0, 0, _width, _height, c); }
  void drawCircle(int16_t x, int16_t y, int16_t r, uint16_t c) { corners(x, y, r, 0, 0, c, false); }
  void fillCircle(int16_t x, int16_t y, int16_t r, uint16_t c) { corners(x, y, r, 0, 0, c, true); }
  void drawRoundRect(int16_t x, int16_t y, int16_t w, int16_t h, int16_t r, uint16_t c) {
    row(x + r, y, w - 2 * r, c); row(x + r, y + h - 1, w - 2 * r, c); drawFastVLine(x, y + r, h - 2 * r, c); drawFastVLine(x + w - 1, y + r, h - 2 * r, c); corners(x + r, y + r, r, w - 2 * r - 1, h - 2 * r - 1, c, false);
  }
  void fillRoundRect(int16_t x, int16_t y, int16_t w, int16_t h, int16_t r, uint16_t c) { fillRect(x, y + r, w, h - 2 * r, c); corners(x + r, y + r, r, w - 2 * r - 1, h - 2 * r - 1, c, true); }
  void drawTriangle(int16_t a, int16_t b, int16_t d, int16_t e, int16_t f, int16_t g, uint16_t c) { drawLine(a, b, d, e, c); drawLine(d, e, f, g, c); drawLine(f, g, a, b, c); }
  void fillTriangle(int16_t x0, int16_t y0, int16_t x1, int16_t y1, int16_t x2, int16_t y2, uint16_t c) {
    if (y0 > y1) { swap(x0, x1); swap(y0, y1); } if (y1 > y2) { swap(x1, x2); swap(y1, y2); } if (y0 > y1) { swap(x0, x1); swap(y0, y1); }
    for (int16_t y = y0; y <= y2; y++) {
      int16_t a = y2 == y0 ? x0 : x0 + (int32_t)(x2 - x0) * (y - y0) / (y2 - y0), b = y < y1 ? x0 + (int32_t)(x1 - x0) * (y - y0) / (y1 - y0) : y2 == y1 ? x1 : x1 + (int32_t)(x2 - x1) * (y - y1) / (y2 - y1);
      if (a > b) swap(a, b); row(a, y, b - a + 1, c); if (y0 == y2) { row(min(x1, x2), y, abs(x2 - x1) + 1, c); }
    }
  }
  void drawBitmap(int16_t x, int16_t y, const uint8_t *p, int16_t w, int16_t h, uint16_t c) { for (int16_t j = 0; j < h; j++) for (int16_t i = 0; i < w; i++) if (pgm_read_byte(p + j * ((w + 7) / 8) + i / 8) & (0x80 >> (i & 7))) drawPixel(x + i, y + j, c); }
  void drawBitmap(int16_t x, int16_t y, uint8_t *p, int16_t w, int16_t h, uint16_t c) { for (int16_t j = 0; j < h; j++) for (int16_t i = 0; i < w; i++) if (p[j * ((w + 7) / 8) + i / 8] & (0x80 >> (i & 7))) drawPixel(x + i, y + j, c); }
  void drawChar(int16_t x, int16_t y, unsigned char ch, uint16_t c, uint16_t b, uint8_t s) {
    for (uint8_t i = 0; i < 6; i++) {
      uint8_t v = i == 5 ? 0 : ch >= 32 && ch < 127 ? pgm_read_byte(bzFont + (ch - 32) * 5 + i) : ch == 247 ? (uint8_t)(0x07050700UL >> (24 - 8 * i)) : 0; if (i == 4 && ch == 247) v = 0;
      for (uint8_t j = 0; j < 8; j++, v >>= 1) if (v & 1) fillRect(x + i * s, y + j * s, s, s, c); else if (b != c) fillRect(x + i * s, y + j * s, s, s, b);
    }
  }
  void getTextBounds(const char *t, int16_t x, int16_t y, int16_t *x1, int16_t *y1, uint16_t *w, uint16_t *h) {
    int16_t a = x, most = x, low = y; if (*t) low = y + 8 * textsize;
    for (; *t; t++) { if (*t == '\\n') { a = x; low += 8 * textsize; } else if (*t != '\\r') { a += 6 * textsize; if (a > most) most = a; } }
    *x1 = x; *y1 = y; *w = most - x; *h = low - y;
  }
  void getTextBounds(const String &t, int16_t x, int16_t y, int16_t *x1, int16_t *y1, uint16_t *w, uint16_t *h) { getTextBounds(t.c_str(), x, y, x1, y1, w, h); }
  size_t write(uint8_t ch) {
    if (ch == '\\n') { cursor_x = 0; cursor_y += textsize * 8; } else if (ch != '\\r') {
      if (wrap && cursor_x + textsize * 6 > _width) { cursor_x = 0; cursor_y += textsize * 8; }
      drawChar(cursor_x, cursor_y, ch, textcolor, textbgcolor, textsize); cursor_x += textsize * 6;
    }
    return 1;
  }
#ifdef BANAO_ESP
  template <class... A> size_t printf(const char *f, A... a) { BzArg v[] = {BzArg(a)..., BzArg(0L)}; bzFormat(*this, f, v, sizeof...(a)); return 0; }
#endif
  using Print::write; size_t write(int c) { return write((uint8_t)c); } size_t write(long c) { return write((uint8_t)c); }
};
`

const SSD1306 = `#pragma once
#include <Wire.h>
#include <Adafruit_GFX.h>
#define SSD1306_BLACK 0
#define SSD1306_WHITE 1
#define SSD1306_INVERSE 2
#ifndef BLACK
#define BLACK 0
#define WHITE 1
#define INVERSE 2
#endif
#define SSD1306_EXTERNALVCC 1
#define SSD1306_SWITCHCAPVCC 2
class Adafruit_SSD1306 : public Adafruit_GFX {
  TwoWire *wire; uint8_t addr, buffer[1024];
  void order(uint8_t c) { wire->beginTransmission(addr); wire->write((uint8_t)0); wire->write(c); wire->endTransmission(); }
public:
  Adafruit_SSD1306(uint8_t w, uint8_t h, TwoWire *t, int8_t = -1, uint32_t = 400000UL, uint32_t = 100000UL) : Adafruit_GFX(w > 128 ? 128 : w, h > 64 ? 64 : h), wire(t), addr(0x3C) {}
  bool begin(uint8_t power = SSD1306_SWITCHCAPVCC, uint8_t a = 0, bool = true, bool start = true) {
    addr = a ? a : HEIGHT == 32 ? 0x3C : 0x3D; clearDisplay(); if (start) wire->begin(); wire->setClock(400000UL);
    const uint8_t all[] = { 0xAE, 0xD5, 0x80, 0xA8, (uint8_t)(HEIGHT - 1), 0xD3, 0, 0x40, 0x8D, (uint8_t)(power == SSD1306_EXTERNALVCC ? 0x10 : 0x14), 0x20, 0, 0xA1, 0xC8, 0xDA, (uint8_t)(HEIGHT == 64 ? 0x12 : 2), 0x81, 0xCF, 0xD9, 0xF1, 0xDB, 0x40, 0xA4, 0xA6, 0x2E, 0xAF };
    for (uint8_t i = 0; i < sizeof all; i++) order(all[i]);
    wire->setClock(100000UL); return true;
  }
  void clearDisplay() { memset(buffer, 0, sizeof buffer); }
  void invertDisplay(bool i) { order(i ? 0xA7 : 0xA6); }
  void dim(bool d) { order(0x81); order(d ? 0 : 0xCF); }
  uint8_t *getBuffer() { return buffer; }
  void drawPixel(int16_t x, int16_t y, uint16_t c) {
    if (x < 0 || y < 0 || x >= _width || y >= _height) return;
    if (rotation & 1) swap(x, y);
    if (rotation == 1 || rotation == 2) x = WIDTH - 1 - x;
    if (rotation >= 2) y = HEIGHT - 1 - y;
    uint8_t *p = buffer + x + (y >> 3) * WIDTH, bit = 1 << (y & 7); if (c == 1) *p |= bit; else if (c == 0) *p &= ~bit; else if (c == 2) *p ^= bit; else *p |= bit;
  }
  bool getPixel(int16_t x, int16_t y) { return x >= 0 && y >= 0 && x < WIDTH && y < HEIGHT && (buffer[x + (y >> 3) * WIDTH] >> (y & 7) & 1); }
  void display() {
    wire->setClock(400000UL); order(0x22); order(0); order(0xFF); order(0x21); order(0); order(WIDTH - 1);
    for (uint16_t i = 0, n = (uint16_t)WIDTH * (HEIGHT / 8); i < n;) { wire->beginTransmission(addr); wire->write((uint8_t)0x40); for (uint8_t k = 0; k < 31 && i < n; k++) wire->write(buffer[i++]); wire->endTransmission(); }
    wire->setClock(100000UL);
  }
};
`
/** SPI.h: many sketches name it, although this screen does not use it */
export const OLED: Record<string, string> = { 'Adafruit_GFX.h': GFX, 'Adafruit_SSD1306.h': SSD1306, 'SPI.h': '#pragma once\n' }
