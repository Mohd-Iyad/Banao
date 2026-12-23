// FastLED for the colour lights, and AccelStepper for the stepper motor, for every board.
// Written for Banao with the names people know from the real ones.
import { PULSES } from './shine.ts'

const COLOURS: Record<string, number> = {
  AliceBlue: 0xf0f8ff, Amethyst: 0x9966cc, Aqua: 0x00ffff, Aquamarine: 0x7fffd4, Azure: 0xf0ffff, Beige: 0xf5f5dc, Black: 0, Blue: 0x0000ff, BlueViolet: 0x8a2be2, Brown: 0xa52a2a, CadetBlue: 0x5f9ea0, Chartreuse: 0x7fff00, Chocolate: 0xd2691e, Coral: 0xff7f50, CornflowerBlue: 0x6495ed,
  Crimson: 0xdc143c, Cyan: 0x00ffff, DarkBlue: 0x00008b, DarkCyan: 0x008b8b, DarkGoldenrod: 0xb8860b, DarkGray: 0xa9a9a9, DarkGreen: 0x006400, DarkMagenta: 0x8b008b, DarkOliveGreen: 0x556b2f, DarkOrange: 0xff8c00, DarkOrchid: 0x9932cc, DarkRed: 0x8b0000, DarkViolet: 0x9400d3, DeepPink: 0xff1493,
  DeepSkyBlue: 0x00bfff, DodgerBlue: 0x1e90ff, FireBrick: 0xb22222, ForestGreen: 0x228b22, Fuchsia: 0xff00ff, Gold: 0xffd700, Goldenrod: 0xdaa520, Gray: 0x808080, Grey: 0x808080, Green: 0x008000, GreenYellow: 0xadff2f, HotPink: 0xff69b4, IndianRed: 0xcd5c5c, Indigo: 0x4b0082, Lavender: 0xe6e6fa,
  LawnGreen: 0x7cfc00, LightBlue: 0xadd8e6, LightGreen: 0x90ee90, LightPink: 0xffb6c1, LightSkyBlue: 0x87cefa, LightYellow: 0xffffe0, Lime: 0x00ff00, LimeGreen: 0x32cd32, Magenta: 0xff00ff, Maroon: 0x800000, MediumAquamarine: 0x66cdaa, MediumBlue: 0x0000cd, MidnightBlue: 0x191970, Navy: 0x000080,
  Olive: 0x808000, OliveDrab: 0x6b8e23, Orange: 0xffa500, OrangeRed: 0xff4500, Orchid: 0xda70d6, Pink: 0xffc0cb, Plum: 0xdda0dd, Purple: 0x800080, Red: 0xff0000, RoyalBlue: 0x4169e1, Salmon: 0xfa8072, SeaGreen: 0x2e8b57, Silver: 0xc0c0c0, SkyBlue: 0x87ceeb, SpringGreen: 0x00ff7f, SteelBlue: 0x4682b4,
  Teal: 0x008080, Tomato: 0xff6347, Turquoise: 0x40e0d0, Violet: 0xee82ee, White: 0xffffff, Yellow: 0xffff00, YellowGreen: 0x9acd32,
}
/** Sixteen colours that melt into each other */
const PALETTES: Record<string, string | number[]> = {
  RainbowColors_p: [0xff0000, 0xd52a00, 0xab5500, 0xab7f00, 0xabab00, 0x56d500, 0x00ff00, 0x00d52a, 0x00ab55, 0x0056aa, 0x0000ff, 0x2a00d5, 0x5500ab, 0x7f0081, 0xab0055, 0xd5002b],
  PartyColors_p: [0x5500ab, 0x84007c, 0xb5004b, 0xe5001b, 0xe81700, 0xb84700, 0xab7700, 0xabab00, 0xab5500, 0xdd2200, 0xf2000e, 0xc2003e, 0x8f0071, 0x5f00a1, 0x2f00d0, 0x0007f9],
  OceanColors_p: 'MidnightBlue DarkBlue MidnightBlue Navy DarkBlue MediumBlue SeaGreen Teal CadetBlue Blue DarkCyan CornflowerBlue Aquamarine SeaGreen Aqua LightSkyBlue',
  LavaColors_p: 'Black Maroon Black Maroon DarkRed DarkRed Maroon DarkRed DarkRed DarkRed Red Orange White Orange Red DarkRed',
  ForestColors_p: 'DarkGreen DarkGreen DarkOliveGreen DarkGreen Green ForestGreen OliveDrab Green SeaGreen MediumAquamarine LimeGreen YellowGreen LightGreen LawnGreen MediumAquamarine ForestGreen',
  CloudColors_p: 'Blue DarkBlue DarkBlue DarkBlue DarkBlue DarkBlue DarkBlue DarkBlue Blue DarkBlue SkyBlue SkyBlue LightBlue White LightBlue SkyBlue',
  HeatColors_p: [0x000000, 0x330000, 0x660000, 0x990000, 0xcc0000, 0xff0000, 0xff3300, 0xff6600, 0xff9900, 0xffcc00, 0xffff00, 0xffff33, 0xffff66, 0xffff99, 0xffffcc, 0xffffff],
}
const numbers = (p: string | number[]) => (typeof p === 'string' ? p.split(' ').map(n => COLOURS[n]) : p).map(v => `0x${v.toString(16)}`).join(',')

const FAST = `#pragma once
#include <Arduino.h>
#define FASTLED_VERSION 3010003
${PULSES}typedef uint8_t fract8;
inline uint8_t scale8(uint8_t v, uint8_t by) { return ((uint16_t)v * (1 + (uint16_t)by)) >> 8; }
inline uint8_t scale8_video(uint8_t v, uint8_t by) { return (((uint16_t)v * by) >> 8) + (v && by ? 1 : 0); }
inline uint16_t scale16(uint16_t v, uint16_t by) { return ((uint32_t)v * (1 + (uint32_t)by)) >> 16; }
inline uint8_t qadd8(uint8_t a, uint8_t b) { uint16_t v = a + b; return v > 255 ? 255 : v; }
inline uint8_t qsub8(uint8_t a, uint8_t b) { return a > b ? a - b : 0; }
inline uint8_t lerp8by8(uint8_t a, uint8_t b, uint8_t by) { return b > a ? a + scale8(b - a, by) : a - scale8(a - b, by); }
inline uint8_t map8(uint8_t v, uint8_t lo, uint8_t hi) { return lo + scale8(v, hi - lo); }
inline uint8_t triwave8(uint8_t v) { if (v & 128) v = 255 - v; return v << 1; }
inline uint8_t ease8InOutQuad(uint8_t v) { uint8_t j = v & 128 ? 255 - v : v, k = scale8(j, j) << 1; return v & 128 ? 255 - k : k; }
static uint16_t bzSeed = 1337;
inline uint16_t random16() { return bzSeed = bzSeed * 2053 + 13849; } inline uint16_t random16(uint16_t to) { return ((uint32_t)random16() * to) >> 16; } inline uint16_t random16(uint16_t from, uint16_t to) { return from + random16(to - from); }
inline uint8_t random8() { uint16_t v = random16(); return (uint8_t)v + (uint8_t)(v >> 8); } inline uint8_t random8(uint8_t to) { return ((uint16_t)random8() * to) >> 8; } inline uint8_t random8(uint8_t from, uint8_t to) { return from + random8(to - from); }
inline void random16_set_seed(uint16_t s) { bzSeed = s; } inline void random16_add_entropy(uint16_t e) { bzSeed += e; }
inline uint8_t sin8(uint8_t a) {
  static const uint8_t steps[8] = {0, 49, 49, 41, 90, 27, 117, 10};
  uint8_t o = a & 64 ? 255 - a : a; o &= 63; uint8_t part = o & 15; if (a & 64) part++; const uint8_t *p = steps + (o >> 4) * 2;
  int8_t y = p[0] + ((p[1] * part) >> 4); return (a & 128 ? -y : y) + 128;
}
inline uint8_t cos8(uint8_t a) { return sin8(a + 64); }
inline int16_t sin16(uint16_t a) { return sin(a * 9.58738e-5f) * 32767; } inline int16_t cos16(uint16_t a) { return sin16(a + 16384); }
/** Goes round so many times a minute */
inline uint16_t beat16(uint16_t bpm, uint32_t from = 0) { return ((uint32_t)(millis() - from) * (bpm < 256 ? bpm << 8 : bpm) * 280) >> 16; }
inline uint8_t beat8(uint16_t bpm, uint32_t from = 0) { return beat16(bpm, from) >> 8; }
inline uint8_t beatsin8(uint16_t bpm, uint8_t lo = 0, uint8_t hi = 255, uint32_t from = 0, uint8_t shift = 0) { return lo + scale8(sin8(beat8(bpm, from) + shift), hi - lo); }
inline uint16_t beatsin16(uint16_t bpm, uint16_t lo = 0, uint16_t hi = 65535, uint32_t from = 0, uint16_t shift = 0) { return lo + scale16((uint16_t)sin16(beat16(bpm, from) + shift) + 32768U, hi - lo); }

struct CHSV { union { struct { union { uint8_t hue, h; }; union { uint8_t sat, saturation, s; }; union { uint8_t val, value, v; }; }; uint8_t raw[3]; }; CHSV() : raw{0, 0, 0} {} CHSV(uint8_t a, uint8_t b, uint8_t c) : raw{a, b, c} {} };
struct CRGB;
inline void hsv2rgb_rainbow(const CHSV &c, CRGB &to);
struct CRGB {
  union { struct { union { uint8_t r, red; }; union { uint8_t g, green; }; union { uint8_t b, blue; }; }; uint8_t raw[3]; };
  enum HTMLColorCode : uint32_t { ${Object.entries(COLOURS).map(([n, v]) => `${n} = 0x${v.toString(16)}`).join(', ')} };
  CRGB() : raw{0, 0, 0} {}
  CRGB(uint8_t x, uint8_t y, uint8_t z) : raw{x, y, z} {}
  CRGB(uint32_t c) : raw{(uint8_t)(c >> 16), (uint8_t)(c >> 8), (uint8_t)c} {}
  CRGB(HTMLColorCode c) : CRGB((uint32_t)c) {}
  CRGB(const CHSV &c) { hsv2rgb_rainbow(c, *this); }
  uint8_t &operator[](uint8_t i) { return raw[i]; } const uint8_t &operator[](uint8_t i) const { return raw[i]; }
  CRGB &setRGB(uint8_t x, uint8_t y, uint8_t z) { r = x; g = y; b = z; return *this; } CRGB &setHSV(uint8_t h, uint8_t s, uint8_t v) { return *this = CRGB(CHSV(h, s, v)); } CRGB &setHue(uint8_t h) { return setHSV(h, 255, 255); } CRGB &setColorCode(uint32_t c) { return *this = CRGB(c); }
  CRGB &operator+=(const CRGB &o) { r = qadd8(r, o.r); g = qadd8(g, o.g); b = qadd8(b, o.b); return *this; } CRGB &operator-=(const CRGB &o) { r = qsub8(r, o.r); g = qsub8(g, o.g); b = qsub8(b, o.b); return *this; }
  CRGB &operator|=(const CRGB &o) { if (o.r > r) r = o.r; if (o.g > g) g = o.g; if (o.b > b) b = o.b; return *this; }
  CRGB &nscale8(uint8_t by) { r = scale8(r, by); g = scale8(g, by); b = scale8(b, by); return *this; } CRGB &nscale8_video(uint8_t by) { r = scale8_video(r, by); g = scale8_video(g, by); b = scale8_video(b, by); return *this; }
  CRGB &operator%=(uint8_t by) { return nscale8_video(by); } CRGB &fadeToBlackBy(uint8_t by) { return nscale8(255 - by); } CRGB &fadeLightBy(uint8_t by) { return nscale8_video(255 - by); }
  CRGB &operator*=(uint8_t n) { r = (uint16_t)r * n > 255 ? 255 : r * n; g = (uint16_t)g * n > 255 ? 255 : g * n; b = (uint16_t)b * n > 255 ? 255 : b * n; return *this; } CRGB &operator/=(uint8_t n) { r /= n; g /= n; b /= n; return *this; }
  CRGB operator-() const { return CRGB(255 - r, 255 - g, 255 - b); } explicit operator bool() const { return r || g || b; }
  uint8_t getAverageLight() const { return ((uint16_t)r + g + b) / 3; } uint8_t getLuma() const { return scale8(r, 54) + scale8(g, 183) + scale8(b, 18); }
  CRGB lerp8(const CRGB &o, uint8_t by) const { return CRGB(lerp8by8(r, o.r, by), lerp8by8(g, o.g, by), lerp8by8(b, o.b, by)); }
};
inline bool operator==(const CRGB &a, const CRGB &b) { return a.r == b.r && a.g == b.g && a.b == b.b; } inline bool operator!=(const CRGB &a, const CRGB &b) { return !(a == b); }
inline CRGB operator+(CRGB a, const CRGB &b) { return a += b; } inline CRGB operator-(CRGB a, const CRGB &b) { return a -= b; } inline CRGB operator%(CRGB a, uint8_t by) { return a %= by; }
/** A rainbow with as much yellow and orange as the eye expects */
inline void hsv2rgb_rainbow(const CHSV &c, CRGB &to) {
  uint8_t o = (c.h & 31) << 3, x = scale8(o, 85), y = scale8(o, 170), r, g, b;
  switch (c.h >> 5) {
    case 0: r = 255 - x; g = x; b = 0; break; case 1: r = 171; g = 85 + x; b = 0; break; case 2: r = 171 - y; g = 170 + x; b = 0; break; case 3: r = 0; g = 255 - x; b = x; break;
    case 4: r = 0; g = 171 - y; b = 85 + y; break; case 5: r = x; g = 0; b = 255 - x; break; case 6: r = 85 + x; g = 0; b = 171 - x; break; default: r = 170 + x; g = 0; b = 85 - x;
  }
  if (c.s != 255) { if (!c.s) r = g = b = 255; else { uint8_t pale = scale8_video(255 - c.s, 255 - c.s), by = 255 - pale; r = scale8(r, by) + pale; g = scale8(g, by) + pale; b = scale8(b, by) + pale; } }
  if (c.v != 255) { uint8_t v = scale8_video(c.v, c.v); r = v ? scale8(r, v) : 0; g = v ? scale8(g, v) : 0; b = v ? scale8(b, v) : 0; }
  to.r = r; to.g = g; to.b = b;
}
inline void hsv2rgb_spectrum(const CHSV &c, CRGB &to) { hsv2rgb_rainbow(c, to); }

inline void fill_solid(CRGB *p, uint16_t n, const CRGB &c) { while (n--) *p++ = c; }
inline void fill_rainbow(CRGB *p, uint16_t n, uint8_t hue, uint8_t step = 5) { for (; n--; hue += step) *p++ = CHSV(hue, 240, 255); }
inline void fill_gradient_RGB(CRGB *p, uint16_t n, const CRGB &a, const CRGB &b) { for (uint16_t i = 0; i < n; i++) p[i] = a.lerp8(b, n > 1 ? (uint32_t)i * 255 / (n - 1) : 0); }
inline void fill_gradient_RGB(CRGB *p, uint16_t n, const CRGB &a, const CRGB &b, const CRGB &c) { uint16_t half = n / 2; fill_gradient_RGB(p, half + 1, a, b); fill_gradient_RGB(p + half, n - half, b, c); }
inline void nscale8(CRGB *p, uint16_t n, uint8_t by) { while (n--) (p++)->nscale8(by); }
inline void fadeToBlackBy(CRGB *p, uint16_t n, uint8_t by) { nscale8(p, n, 255 - by); } inline void fadeLightBy(CRGB *p, uint16_t n, uint8_t by) { while (n--) (p++)->fadeLightBy(by); }
inline CRGB blend(const CRGB &a, const CRGB &b, uint8_t by) { return a.lerp8(b, by); } inline CRGB &nblend(CRGB &a, const CRGB &b, uint8_t by) { return a = a.lerp8(b, by); }
inline void blur1d(CRGB *p, uint16_t n, uint8_t by) { CRGB carry; for (uint16_t i = 0; i < n; i++) { CRGB now = p[i], part = now; part.nscale8(by >> 1); now.nscale8(255 - by); now += carry; if (i) p[i - 1] += part; p[i] = now; carry = part; } }
inline CRGB HeatColor(uint8_t t) { uint8_t v = scale8_video(t, 191), up = (v & 63) << 2; return v & 128 ? CRGB(255, 255, up) : v & 64 ? CRGB(255, up, 0) : CRGB(up, 0, 0); }

typedef enum { NOBLEND, LINEARBLEND, LINEARBLEND_NOWRAP } TBlendType;
typedef uint32_t TProgmemRGBPalette16[16];
${Object.entries(PALETTES).map(([n, p]) => `static const TProgmemRGBPalette16 ${n} PROGMEM = {${numbers(p)}};`).join('\n')}
struct CRGBPalette16 {
  CRGB entries[16];
  CRGBPalette16() {} CRGBPalette16(const TProgmemRGBPalette16 &p) { for (uint8_t i = 0; i < 16; i++) entries[i] = CRGB((uint32_t)pgm_read_dword(p + i)); }
  CRGBPalette16(const CRGB &a) { fill_solid(entries, 16, a); } CRGBPalette16(const CRGB &a, const CRGB &b) { fill_gradient_RGB(entries, 16, a, b); } CRGBPalette16(const CRGB &a, const CRGB &b, const CRGB &c) { fill_gradient_RGB(entries, 16, a, b, c); }
  CRGBPalette16(const CRGB &a, const CRGB &b, const CRGB &c, const CRGB &d, const CRGB &e, const CRGB &f, const CRGB &g, const CRGB &h, const CRGB &i, const CRGB &j, const CRGB &k, const CRGB &l, const CRGB &m, const CRGB &n, const CRGB &o, const CRGB &p) { const CRGB all[16] = {a, b, c, d, e, f, g, h, i, j, k, l, m, n, o, p}; memcpy(entries, all, sizeof all); }
  CRGB &operator[](uint8_t i) { return entries[i]; } const CRGB &operator[](uint8_t i) const { return entries[i]; }
};
inline CRGB ColorFromPalette(const CRGBPalette16 &p, uint8_t at, uint8_t bright = 255, TBlendType way = LINEARBLEND) { uint8_t i = at >> 4, part = (at & 15) << 4; CRGB c = p[i]; if (way != NOBLEND && part && !(way == LINEARBLEND_NOWRAP && i == 15)) c = c.lerp8(p[(i + 1) & 15], part); return bright == 255 ? c : c.nscale8_video(bright); }

enum EOrder { RGB = 0012, RBG = 0021, GRB = 0102, GBR = 0120, BRG = 0201, BGR = 0210 };
enum LEDColorCorrection { TypicalSMD5050 = 0xFFB0F0, TypicalLEDStrip = 0xFFB0F0, UncorrectedColor = 0xFFFFFF, UncorrectedTemperature = 0xFFFFFF };
template <uint8_t PIN, EOrder O = GRB> class WS2812B {}; template <uint8_t PIN, EOrder O = GRB> class WS2812 {}; template <uint8_t PIN, EOrder O = GRB> class WS2811 {}; template <uint8_t PIN, EOrder O = GRB> class WS2813 {}; template <uint8_t PIN, EOrder O = GRB> class SK6812 {}; template <uint8_t PIN> class NEOPIXEL {};
class CLEDController {
public:
  CRGB *leds; uint16_t many; uint8_t pin; uint16_t order; CLEDController *next;
  CLEDController &setCorrection(uint32_t) { return *this; } CLEDController &setTemperature(uint32_t) { return *this; } CLEDController &setDither(uint8_t = 1) { return *this; }
  CRGB *getLeds() { return leds; } uint16_t size() { return many; }
  void show(uint8_t bright) {
    BzPulses line(pin); uint8_t a = order >> 6 & 3, b = order >> 3 & 3, c = order & 3;
    for (uint16_t i = 0; i < many; i++) { const uint8_t *p = leds[i].raw; uint8_t all[3] = {p[a], p[b], p[c]}; if (bright != 255) for (uint8_t k = 0; k < 3; k++) all[k] = scale8_video(all[k], bright); line.send(all, 3); }
  }
};
class CFastLED {
  CLEDController *first; uint8_t bright; unsigned long ended, wait, shown; uint16_t fps;
public:
  CFastLED() : first(0), bright(255), ended(0), wait(0), shown(0), fps(0) {}
  CLEDController &add(CRGB *p, uint16_t n, uint8_t pin, uint16_t order) { CLEDController *c = new CLEDController(); c->leds = p; c->many = n; c->pin = pin; c->order = order; c->next = 0; CLEDController **at = &first; while (*at) at = &(*at)->next; *at = c; pinMode(pin, OUTPUT); digitalWrite(pin, LOW); return *c; }
  template <template <uint8_t, EOrder> class KIND, uint8_t PIN, EOrder O> CLEDController &addLeds(CRGB *p, long n, long from = 0) { return add(p + from, n, PIN, O); }
  template <template <uint8_t, EOrder> class KIND, uint8_t PIN> CLEDController &addLeds(CRGB *p, long n, long from = 0) { return add(p + from, n, PIN, RGB); }
  template <template <uint8_t> class KIND, uint8_t PIN> CLEDController &addLeds(CRGB *p, long n, long from = 0) { return add(p + from, n, PIN, GRB); }
  void setBrightness(uint8_t b) { bright = b; } uint8_t getBrightness() { return bright; }
  void show(uint8_t b) {
    while (wait && micros() - shown < wait) {} while (micros() - ended < 300) {}
    shown = micros(); uint8_t s = SREG; cli(); for (CLEDController *c = first; c; c = c->next) c->show(b); SREG = s; ended = micros(); fps++;
  }
  void show() { show(bright); }
  void showColor(const CRGB &c) { for (CLEDController *x = first; x; x = x->next) fill_solid(x->leds, x->many, c); show(); }
  void clear(bool now = false) { for (CLEDController *c = first; c; c = c->next) fill_solid(c->leds, c->many, CRGB()); if (now) show(); } void clearData() { clear(); }
  void delay(unsigned long ms) { unsigned long t = millis(); do { show(); ::delay(1); } while (millis() - t < ms); }
  void setMaxRefreshRate(uint16_t n, bool = false) { wait = n ? 1000000UL / n : 0; }
  void setMaxPowerInVoltsAndMilliamps(uint8_t, uint32_t) {} void setMaxPowerInMilliWatts(uint32_t) {} void setCorrection(uint32_t) {} void setTemperature(uint32_t) {} void setDither(uint8_t = 1) {}
  int size() { return first ? first->many : 0; } CRGB *leds() { return first ? first->leds : 0; } CLEDController &operator[](int n) { CLEDController *c = first; while (n-- && c->next) c = c->next; return *c; }
};
static CFastLED FastLED;
struct BzEvery { unsigned long gap, last; BzEvery(unsigned long g) : gap(g), last(millis()) {} operator bool() { unsigned long now = millis(); if (now - last < gap) return false; last = now; return true; } };
#define BZ_JOIN2(a, b) a##b
#define BZ_JOIN(a, b) BZ_JOIN2(a, b)
#define EVERY_N_MILLISECONDS(N) static BzEvery BZ_JOIN(bzEvery, __LINE__)(N); if (BZ_JOIN(bzEvery, __LINE__))
#define EVERY_N_MILLIS(N) EVERY_N_MILLISECONDS(N)
#define EVERY_N_SECONDS(N) EVERY_N_MILLISECONDS((N) * 1000UL)
`

/** Goes faster step by step, and slower again before it arrives. The gap between steps follows "Generate stepper-motor speed profiles in real time" by D. Austin. */
const GLIDE = `#pragma once
#include <Arduino.h>
class AccelStepper {
public:
  typedef enum { FUNCTION = 0, DRIVER = 1, FULL2WIRE = 2, FULL3WIRE = 3, FULL4WIRE = 4, HALF3WIRE = 6, HALF4WIRE = 8 } MotorInterfaceType;
private:
  uint8_t kind, pin[4], enable, flip, pulse; long at, goal, n; float rate, most, push, first, gap, least; unsigned long wait, last; bool up, off; void (*go)(), (*back)();
  uint8_t wires() const { return kind == 4 || kind == 8 ? 4 : kind == 3 || kind == 6 ? 3 : 2; }
  void out(uint8_t m) { for (uint8_t i = 0; i < wires(); i++) digitalWrite(pin[i], (m >> i & 1) ^ (flip >> i & 1)); }
  void hold(long s) {
    static const uint8_t TWO[4] = {2, 3, 1, 0}, FOUR[4] = {5, 6, 10, 9}, THREE[3] = {4, 1, 2}, HALF[8] = {1, 5, 4, 6, 2, 10, 8, 9}, HALF3[6] = {4, 5, 1, 3, 2, 6};
    switch (kind) {
      case 0: if (up) go(); else back(); break;
      case 1: out(up ? 2 : 0); out(up ? 3 : 1); delayMicroseconds(pulse); out(up ? 2 : 0); break;
      case 2: out(TWO[s & 3]); break; case 4: out(FOUR[s & 3]); break; case 8: out(HALF[s & 7]); break;
      case 3: out(THREE[(s % 3 + 3) % 3]); break; case 6: out(HALF3[(s % 6 + 6) % 6]); break;
    }
  }
  void plan() {
    long d = goal - at, stop_ = rate * rate / (2 * push);
    if (!d && stop_ <= 1) { wait = 0; rate = 0; n = 0; return; }
    if (d > 0) { if (n > 0) { if (stop_ >= d || !up) n = -stop_; } else if (n < 0 && stop_ < d && up) n = -n; }
    else if (d < 0) { if (n > 0) { if (stop_ >= -d || up) n = -stop_; } else if (n < 0 && stop_ < -d && !up) n = -n; }
    if (!n) { gap = first; up = d > 0; } else { gap -= 2 * gap / (4 * n + 1); if (gap < least) gap = least; }
    n++; wait = gap; rate = 1000000.0f / gap; if (!up) rate = -rate;
  }
  void set(uint8_t k, uint8_t a, uint8_t b, uint8_t c, uint8_t d) { kind = k; pin[0] = a; pin[1] = b; pin[2] = c; pin[3] = d; enable = 255; flip = 0; pulse = 1; at = goal = n = 0; rate = 0; most = 0; push = 0; first = gap = least = 0; wait = last = 0; up = off = false; go = back = 0; setMaxSpeed(1); setAcceleration(1); }
public:
  AccelStepper(uint8_t k = FULL4WIRE, uint8_t a = 2, uint8_t b = 3, uint8_t c = 4, uint8_t d = 5, bool on = true) { set(k, a, b, c, d); if (on) enableOutputs(); }
  AccelStepper(void (*f)(), void (*b)()) { set(0, 0, 0, 0, 0); go = f; back = b; }
  void moveTo(long to) { if (goal != to) { goal = to; plan(); } } void move(long by) { moveTo(at + by); }
  /** One step if it is time for one. Call it as often as you can. */
  bool runSpeed() { if (!wait) return false; unsigned long now = micros(); if (now - last < wait) return false; at += up ? 1 : -1; hold(at); last = now; return true; }
  bool run() { if (runSpeed()) plan(); return rate != 0 || goal != at; }
  void setMaxSpeed(float s) { if (s < 0) s = -s; if (s != most && s) { most = s; least = 1000000.0f / s; if (n > 0) { n = rate * rate / (2 * push); plan(); } } } float maxSpeed() { return most; }
  void setAcceleration(float a) { if (a < 0) a = -a; if (!a || a == push) return; n = push ? n * (push / a) : n; first = 0.676f * sqrt(2.0f / a) * 1000000.0f; push = a; plan(); } float acceleration() { return push; }
  void setSpeed(float s) { if (s == rate) return; s = constrain(s, -most, most); if (s == 0) wait = 0; else { wait = fabs(1000000.0f / s); up = s > 0; } rate = s; } float speed() { return rate; }
  long distanceToGo() { return goal - at; } long targetPosition() { return goal; } long currentPosition() { return at; }
  void setCurrentPosition(long p) { goal = at = p; n = 0; wait = 0; rate = 0; }
  void runToPosition() { while (run()) yield(); } void runToNewPosition(long p) { moveTo(p); runToPosition(); }
  bool runSpeedToPosition() { if (goal == at) return false; up = goal > at; return runSpeed(); }
  void stop() { if (rate == 0) return; long d = rate * rate / (2 * push) + 1; move(rate > 0 ? d : -d); }
  bool isRunning() { return !(rate == 0 && goal == at); }
  void disableOutputs() { if (!kind) return; for (uint8_t i = 0; i < wires(); i++) digitalWrite(pin[i], flip >> i & 1); if (enable != 255) digitalWrite(enable, off); }
  void enableOutputs() { if (!kind) return; for (uint8_t i = 0; i < wires(); i++) pinMode(pin[i], OUTPUT); if (enable != 255) { pinMode(enable, OUTPUT); digitalWrite(enable, !off); } }
  void setMinPulseWidth(unsigned us) { pulse = us; }
  void setEnablePin(uint8_t p = 255) { enable = p; if (p != 255) { pinMode(p, OUTPUT); digitalWrite(p, !off); } }
  void setPinsInverted(bool dir = false, bool step = false, bool en = false) { flip = step | dir << 1; off = en; }
  void setPinsInverted(bool a, bool b, bool c, bool d, bool en) { flip = a | b << 1 | c << 2 | d << 3; off = en; }
};
`

/** The files that this code asks for */
export const glideHeaders = (code: string): Record<string, string> => ({ ...(/FastLED\.h/.test(code) && { 'FastLED.h': FAST }), ...(/AccelStepper\.h/.test(code) && { 'AccelStepper.h': GLIDE }) })
