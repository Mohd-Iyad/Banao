// Libraries for the colour lights, the dot display and the remote control, for every board.
// Written for Banao with the names people know from the real ones.

/** Makes light levels look even to the eye */
const GAMMA = Array.from({ length: 256 }, (_, i) => Math.floor((i / 255) ** 2.6 * 255 + 0.5)).join(',')

/** Sends colours to lights of the kind WS2812 */
export const PULSES = `#ifndef BZ_PULSES
#define BZ_PULSES
/** One bit is 1.25 millionths of a second: a short pulse is 0 and a long one is 1. Every step of the chip is counted. */
static void bzPixels(volatile uint8_t *port, uint8_t hi, uint8_t lo, const uint8_t *p, uint16_t n) {
  while (n--) {
    uint8_t b = *p++, i = 8;
    asm volatile(
      "1: st %a[port], %[hi]\\n nop\\n nop\\n nop\\n sbrs %[b], 7\\n st %a[port], %[lo]\\n lsl %[b]\\n nop\\n nop\\n nop\\n nop\\n nop\\n st %a[port], %[lo]\\n nop\\n dec %[i]\\n brne 1b\\n"
      : [b] "+r"(b), [i] "+r"(i) : [port] "e"(port), [hi] "r"(hi), [lo] "r"(lo));
  }
}
/** Finds the way to a pin once, and then sends whole rows of bytes to it. Nothing may come in between. */
struct BzPulses {
  volatile uint8_t *port; uint8_t hi, lo;
  BzPulses(int16_t pin) {
#ifdef BANAO_ESP
    BZ8(0xD0) = pin; port = (volatile uint8_t *)0xD2; hi = 1; lo = 0;
#else
    port = portOutputRegister(digitalPinToPort(pin)); uint8_t mask = digitalPinToBitMask(pin); hi = *port | mask; lo = *port & ~mask;
#endif
  }
  void send(const uint8_t *p, uint16_t n) { bzPixels(port, hi, lo, p, n); }
};
#endif
`
const NEOPIXEL = `#pragma once
#include <Arduino.h>
#define NEO_RGB 0x06
#define NEO_GRB 0x52
#define NEO_BRG 0x58
#define NEO_RGBW 0x1B
#define NEO_GRBW 0xD2
#define NEO_KHZ800 0x0000
#define NEO_KHZ400 0x0100
typedef uint16_t neoPixelType;
static const uint8_t bzGamma[256] PROGMEM = {${GAMMA}};
${PULSES}class Adafruit_NeoPixel {
  uint16_t many, bytes; int16_t pin; uint8_t bright, *px, r_, g_, b_, w_; unsigned long ended; bool ready;
  void order(uint16_t t) { w_ = t >> 6 & 3; r_ = t >> 4 & 3; g_ = t >> 2 & 3; b_ = t & 3; }
  uint8_t each() const { return w_ == r_ ? 3 : 4; }
public:
  Adafruit_NeoPixel(uint16_t n, int16_t p = 6, neoPixelType t = NEO_GRB + NEO_KHZ800) : many(0), bytes(0), pin(p), bright(0), px(0), ended(0), ready(false) { order(t); updateLength(n); }
  Adafruit_NeoPixel() : many(0), bytes(0), pin(-1), bright(0), px(0), ended(0), ready(false) { order(NEO_GRB); }
  ~Adafruit_NeoPixel() { free(px); }
  void begin() { if (pin >= 0) { pinMode(pin, OUTPUT); digitalWrite(pin, LOW); } ready = true; }
  void updateLength(uint16_t n) { free(px); bytes = n * each(); px = (uint8_t *)calloc(bytes, 1); many = px ? n : 0; if (!px) bytes = 0; }
  void updateType(neoPixelType t) { order(t); updateLength(many); }
  void setPin(int16_t p) { pin = p; if (ready) begin(); }
  bool canShow() { return micros() - ended >= 300; }
  void show() {
    if (!px || pin < 0) return; while (!canShow()) {}
    uint8_t s = SREG; cli();
    BzPulses(pin).send(px, bytes);
    SREG = s; ended = micros();
  }
  void setPixelColor(uint16_t n, uint8_t r, uint8_t g, uint8_t b, uint8_t w = 0) {
    if (n >= many) return; uint8_t *p = px + n * each();
    if (bright) { r = r * bright >> 8; g = g * bright >> 8; b = b * bright >> 8; w = w * bright >> 8; }
    if (each() == 4) p[w_] = w; p[r_] = r; p[g_] = g; p[b_] = b;
  }
  void setPixelColor(uint16_t n, uint32_t c) { setPixelColor(n, (uint8_t)(c >> 16), (uint8_t)(c >> 8), (uint8_t)c, (uint8_t)(c >> 24)); }
  uint32_t getPixelColor(uint16_t n) const {
    if (n >= many) return 0; const uint8_t *p = px + n * each(); uint32_t v[4] = {p[b_], p[g_], p[r_], each() == 4 ? p[w_] : 0u};
    if (bright) for (uint8_t i = 0; i < 4; i++) v[i] = (v[i] << 8) / bright;
    return v[3] << 24 | v[2] << 16 | v[1] << 8 | v[0];
  }
  void fill(uint32_t c = 0, uint16_t from = 0, uint16_t n = 0) { uint16_t end = n ? from + n : many; for (uint16_t i = from; i < end && i < many; i++) setPixelColor(i, c); }
  void clear() { if (px) memset(px, 0, bytes); }
  /** As with the real one, colours that are already set are changed too, and lose a little each time */
  void setBrightness(uint8_t b) {
    uint8_t now = b + 1; if (now == bright) return;
    uint8_t old = bright - 1; uint16_t by = !old ? 0 : b == 255 ? 65535U / old : (((uint16_t)now << 8) - 1) / old;
    for (uint16_t i = 0; i < bytes; i++) px[i] = (uint32_t)px[i] * by >> 8;
    bright = now;
  }
  uint8_t getBrightness() const { return bright - 1; }
  uint16_t numPixels() const { return many; }
  uint8_t *getPixels() const { return px; }
  int16_t getPin() const { return pin; }
  static uint32_t Color(uint8_t r, uint8_t g, uint8_t b, uint8_t w = 0) { return (uint32_t)w << 24 | (uint32_t)r << 16 | (uint32_t)g << 8 | b; }
  static uint32_t ColorHSV(uint16_t hue, uint8_t sat = 255, uint8_t val = 255) {
    uint16_t h = (hue * 1530L + 32768) / 65536; uint8_t r, g, b, part = h / 255, x = h % 255;
    switch (part) { case 0: r = 255; g = x; b = 0; break; case 1: r = 255 - x; g = 255; b = 0; break; case 2: r = 0; g = 255; b = x; break; case 3: r = 0; g = 255 - x; b = 255; break; case 4: r = x; g = 0; b = 255; break; case 5: r = 255; g = 0; b = 255 - x; break; default: r = 255; g = b = 0; }
    uint32_t v = 1 + val; uint16_t s = 1 + sat; uint8_t low = 255 - sat;
    return ((((r * s) >> 8) + low) * v & 0xff00) << 8 | ((((g * s) >> 8) + low) * v & 0xff00) | (((b * s) >> 8) + low) * v >> 8;
  }
  static uint8_t gamma8(uint8_t x) { return pgm_read_byte(bzGamma + x); }
  static uint32_t gamma32(uint32_t c) { return Color(gamma8(c >> 16), gamma8(c >> 8), gamma8(c), gamma8(c >> 24)); }
  static uint8_t sine8(uint8_t x) { return sin(x * 0.0245437) * 127.5 + 128; }
  void rainbow(uint16_t first = 0, int8_t reps = 1, uint8_t sat = 255, uint8_t val = 255, bool even = true) {
    for (uint16_t i = 0; i < many; i++) { uint32_t c = ColorHSV(first + (int32_t)i * reps * 65536 / many, sat, val); setPixelColor(i, even ? gamma32(c) : c); }
  }
};
`

/** The Uno has a part in its chip for this. Here the program moves the pins itself, which looks the same from outside, only slower. */
const SPI = `#pragma once
#include <Arduino.h>
#define SPI_MODE0 0x00
#define SPI_MODE1 0x04
#define SPI_MODE2 0x08
#define SPI_MODE3 0x0C
#define SPI_CLOCK_DIV2 4
#define SPI_CLOCK_DIV4 0
#define SPI_CLOCK_DIV8 5
#define SPI_CLOCK_DIV16 1
#define SPI_CLOCK_DIV32 6
#define SPI_CLOCK_DIV64 2
#define SPI_CLOCK_DIV128 3
#define SPI_HAS_TRANSACTION 1
struct SPISettings { uint8_t order, mode; SPISettings(uint32_t = 4000000, uint8_t o = MSBFIRST, uint8_t m = SPI_MODE0) : order(o), mode(m) {} };
class SPIClass {
  uint8_t order, mode;
#ifdef BANAO_ESP
  uint8_t sck, miso, mosi;
  void clock(uint8_t v) { bzDigitalWrite(sck, v); } void data(uint8_t v) { bzDigitalWrite(mosi, v); } uint8_t see() { return bzDigitalRead(miso); }
#elif defined(__AVR_ATmega2560__)
  void clock(uint8_t v) { if (v) PORTB |= 2; else PORTB &= ~2; } void data(uint8_t v) { if (v) PORTB |= 4; else PORTB &= ~4; } uint8_t see() { return PINB >> 3 & 1; }
#else
  void clock(uint8_t v) { if (v) PORTB |= 32; else PORTB &= ~32; } void data(uint8_t v) { if (v) PORTB |= 8; else PORTB &= ~8; } uint8_t see() { return PINB >> 4 & 1; }
#endif
public:
#ifdef BANAO_ESP
  SPIClass(long = 0) : order(MSBFIRST), mode(SPI_MODE0), sck(SCK), miso(MISO), mosi(MOSI) {}
  void begin(long c = -1, long in = -1, long out = -1, long = -1) { if (c >= 0) sck = c; if (in >= 0) miso = in; if (out >= 0) mosi = out; pinMode(sck, OUTPUT); pinMode(mosi, OUTPUT); pinMode(miso, INPUT); clock(mode & 8); }
  void setFrequency(long) {}
  void write(uint8_t v) { transfer(v); }
#else
  SPIClass() : order(MSBFIRST), mode(SPI_MODE0) {}
  void begin() { digitalWrite(SS, HIGH); pinMode(SS, OUTPUT); pinMode(SCK, OUTPUT); pinMode(MOSI, OUTPUT); pinMode(MISO, INPUT); clock(mode & 8); }
#endif
  void end() {}
#ifndef BANAO_ESP
  void attachInterrupt() { SPCR |= _BV(SPIE); } void detachInterrupt() { SPCR &= ~_BV(SPIE); }
#endif
  void beginTransaction(SPISettings s) { order = s.order; mode = s.mode; clock(mode & 8); }
  void endTransaction() {}
  void setBitOrder(uint8_t o) { order = o; } void setDataMode(uint8_t m) { mode = m; clock(m & 8); } void setClockDivider(uint8_t) {}
  uint8_t transfer(uint8_t v) {
    uint8_t got = 0, rest = mode & 8 ? HIGH : LOW, late = mode & 4;
    for (uint8_t i = 0; i < 8; i++) {
      uint8_t b = order == LSBFIRST ? i : 7 - i;
      if (late) { clock(!rest); data(v >> b & 1); clock(rest); if (see()) got |= 1 << b; }
      else { data(v >> b & 1); clock(!rest); if (see()) got |= 1 << b; clock(rest); }
    }
    return got;
  }
  uint16_t transfer16(uint16_t v) { if (order == LSBFIRST) { uint16_t lo = transfer((uint8_t)v); return lo | (uint16_t)transfer((uint8_t)(v >> 8)) << 8; } uint16_t hi = transfer((uint8_t)(v >> 8)); return hi << 8 | transfer((uint8_t)v); }
  void transfer(void *p, size_t n) { uint8_t *b = (uint8_t *)p; while (n--) { *b = transfer(*b); b++; } }
};
static SPIClass SPI;
`

const LEDCONTROL = `#pragma once
#include <Arduino.h>
static const uint8_t bzBars[128] PROGMEM = {${bars()}};
class LedControl {
  uint8_t dataPin, clockPin, csPin, many, rows[64];
  void send(uint8_t a, uint8_t what, uint8_t v) {
    digitalWrite(csPin, LOW); for (uint8_t i = many; i-- > 0;) { shiftOut(dataPin, clockPin, MSBFIRST, i == a ? what : 0); shiftOut(dataPin, clockPin, MSBFIRST, i == a ? v : 0); }
    digitalWrite(csPin, HIGH);
  }
public:
  LedControl(uint8_t d, uint8_t c, uint8_t cs, uint8_t n = 1) : dataPin(d), clockPin(c), csPin(cs), many(n < 1 || n > 8 ? 8 : n) {
    pinMode(d, OUTPUT); pinMode(c, OUTPUT); pinMode(cs, OUTPUT); digitalWrite(cs, HIGH);
    for (uint8_t i = 0; i < many; i++) { send(i, 15, 0); setScanLimit(i, 7); send(i, 9, 0); clearDisplay(i); shutdown(i, true); }
  }
  uint8_t getDeviceCount() { return many; }
  void shutdown(uint8_t a, bool off) { if (a < many) send(a, 12, !off); }
  void setScanLimit(uint8_t a, uint8_t n) { if (a < many && n < 8) send(a, 11, n); }
  void setIntensity(uint8_t a, uint8_t v) { if (a < many && v < 16) send(a, 10, v); }
  void clearDisplay(uint8_t a) { if (a < many) for (uint8_t r = 0; r < 8; r++) setRow(a, r, 0); }
  void setRow(uint8_t a, uint8_t r, uint8_t v) { if (a >= many || r > 7) return; rows[a * 8 + r] = v; send(a, r + 1, v); }
  void setLed(uint8_t a, uint8_t r, uint8_t c, bool on) { if (a >= many || r > 7 || c > 7) return; uint8_t b = 128 >> c, v = rows[a * 8 + r]; setRow(a, r, on ? v | b : v & ~b); }
  void setColumn(uint8_t a, uint8_t c, uint8_t v) { for (uint8_t r = 0; r < 8; r++) setLed(a, r, c, v >> (7 - r) & 1); }
  void setDigit(uint8_t a, uint8_t d, uint8_t v, bool dot) { if (v < 16) setRow(a, d, pgm_read_byte(bzBars + (v < 10 ? '0' + v : 'A' + v - 10)) | (dot ? 128 : 0)); }
  void setChar(uint8_t a, uint8_t d, char c, bool dot) { setRow(a, d, pgm_read_byte(bzBars + (c & 127)) | (dot ? 128 : 0)); }
};
`
/** Which bars of a number display make each letter, by its ASCII number: bits 6 to 0 are A to G */
function bars(): string {
  const at: Record<string, number> = { 0: 0x7e, 1: 0x30, 2: 0x6d, 3: 0x79, 4: 0x33, 5: 0x5b, 6: 0x5f, 7: 0x70, 8: 0x7f, 9: 0x7b, A: 0x77, B: 0x1f, C: 0x0d, D: 0x3d, E: 0x4f, F: 0x47, H: 0x37, L: 0x0e, P: 0x67, '-': 1, _: 8, '.': 0x80 }
  return Array.from({ length: 128 }, (_, i) => at[String.fromCharCode(i).toUpperCase()] ?? 0).join(',')
}

const REMOTE = `#pragma once
#include <Arduino.h>
#define ENABLE_LED_FEEDBACK true
#define DISABLE_LED_FEEDBACK false
#define USE_DEFAULT_FEEDBACK_LED_PIN 0
#define IRDATA_FLAGS_EMPTY 0
#define IRDATA_FLAGS_IS_REPEAT 1
#define REPEAT 0xFFFFFFFFUL
typedef enum { UNKNOWN = 0, PULSE_WIDTH, PULSE_DISTANCE, APPLE, DENON, JVC, LG, LG2, NEC, NEC2, ONKYO, PANASONIC, KASEIKYO, RC5 = 17, RC6, SAMSUNG = 20, SONY = 23 } decode_type_t;
struct IRData { decode_type_t protocol; uint16_t address, command, extra, numberOfBits; uint8_t flags; uint32_t decodedRawData; };
struct decode_results { decode_type_t decode_type; uint16_t address; uint32_t value; uint8_t bits; bool overflow; };
/** How long each flash and each pause was, in steps of 50 millionths of a second */
static volatile uint8_t bzIrRaw[70], bzIrMany, bzIrDone; static uint8_t bzIrPin = 255, bzIrOn;
#ifdef BANAO_ESP
static volatile unsigned long bzIrLast;
static void bzIrEdge() {
  unsigned long now = micros(), us = now - bzIrLast; bzIrLast = now; if (bzIrDone) return;
  if (!bzIrOn) { if (us < 5000) return; bzIrOn = 1; bzIrMany = 0; return; }
  if (bzIrMany < 70) bzIrRaw[bzIrMany++] = us > 12000 ? 240 : (us + 25) / 50;
}
#else
static volatile uint8_t *bzIrPort; static uint8_t bzIrMask, bzIrWas, bzIrTicks;
ISR(TIMER2_COMPB_vect) {
  if (bzIrTicks < 255) bzIrTicks++; if (bzIrDone) return;
  uint8_t dark = (*bzIrPort & bzIrMask) != 0;
  if (!bzIrOn) { if (!dark) { if (bzIrTicks > 100) { bzIrOn = 1; bzIrMany = 0; bzIrWas = 0; } bzIrTicks = 0; } return; }
  if (dark != bzIrWas) { if (bzIrMany < 70) bzIrRaw[bzIrMany++] = bzIrTicks; bzIrTicks = 0; bzIrWas = dark; }
  else if (dark && bzIrTicks > 100) { bzIrDone = 1; bzIrOn = 0; }
}
#endif
class IRrecv {
  uint8_t pin; uint16_t lastAddress, lastCommand;
public:
  IRData decodedIRData;
  IRrecv(uint8_t p = 255) : pin(p), lastAddress(0), lastCommand(0) { decodedIRData = IRData(); }
  void begin(uint8_t p, bool = false, uint8_t = 0) { pin = p; enableIRIn(); }
  void enableIRIn(bool = false) {
    if (pin == 255) return; pinMode(pin, INPUT); bzIrPin = pin; bzIrDone = bzIrOn = bzIrMany = 0;
#ifdef BANAO_ESP
    bzIrLast = micros(); bzAttach(pin, bzIrEdge, CHANGE);
#else
    BZ_IR_TIMER
#endif
  }
  void start() { enableIRIn(); }
  void stop() {
#ifdef BANAO_ESP
    if (pin != 255) bzDetach(pin);
#else
    TIMSK2 &= ~_BV(OCIE2B);
#endif
  }
  void disableIRIn() { stop(); } void end() { stop(); }
  void setReceivePin(uint8_t p) { pin = p; }
  bool isIdle() { return !bzIrOn; }
  void resume() { bzIrMany = 0; bzIrOn = 0; bzIrDone = 0; }
  bool available() { return ready(); }
  bool ready() {
#ifdef BANAO_ESP
    BzLock l; if (!bzIrDone && bzIrOn && bzIrMany && digitalRead(pin) && micros() - bzIrLast > 5000) { bzIrDone = 1; bzIrOn = 0; }
#endif
    return bzIrDone;
  }
  bool decode() {
    if (!ready()) return false;
    IRData &d = decodedIRData; d = IRData(); uint8_t n = bzIrMany;
    bool long_ = n >= 3 && bzIrRaw[0] > 140 && bzIrRaw[0] < 220;
    if (long_ && n == 3 && bzIrRaw[1] > 30 && bzIrRaw[1] < 60) { d.protocol = NEC; d.address = lastAddress; d.command = lastCommand; d.flags = IRDATA_FLAGS_IS_REPEAT; return true; }
    if (!long_ || n < 67 || bzIrRaw[1] < 70) return true;
    uint32_t v = 0; for (uint8_t i = 0; i < 32; i++) { v >>= 1; if (bzIrRaw[3 + 2 * i] > 22) v |= 0x80000000UL; }
    uint8_t a = v, b = v >> 8, c = v >> 16, e = v >> 24;
    d.protocol = NEC; d.numberOfBits = 32; d.decodedRawData = v; d.address = lastAddress = (uint8_t)~b == a ? a : (uint16_t)b << 8 | a; d.command = lastCommand = (uint8_t)~e == c ? c : (uint16_t)e << 8 | c;
    return true;
  }
  /** The old way, from version 2: the same bits, read the other way round */
  bool decode(decode_results *r) {
    if (!decode()) return false; const IRData &d = decodedIRData; uint32_t v = 0; for (uint8_t i = 0; i < 32; i++) if (d.decodedRawData >> i & 1) v |= 0x80000000UL >> i;
    r->decode_type = d.protocol; r->address = d.address; r->bits = d.numberOfBits; r->overflow = false; r->value = d.flags ? REPEAT : v; return true;
  }
  const char *getProtocolString() { return decodedIRData.protocol == NEC ? "NEC" : "UNKNOWN"; }
  void printIRResultShort(Print *p, bool = true) {
    const IRData &d = decodedIRData; p->print(F("Protocol=")); p->print(getProtocolString());
    if (d.protocol == UNKNOWN) { p->println(); return; }
    p->print(F(" Address=0x")); p->print((unsigned long)d.address, HEX); p->print(F(" Command=0x")); p->print((unsigned long)d.command, HEX);
    if (d.flags) { p->println(F(" Repeat")); return; }
    p->print(F(" Raw-Data=0x")); p->print(d.decodedRawData, HEX); p->println(F(" 32 bits LSB first"));
  }
  void printIRResultMinimal(Print *p) { p->print(F("P=")); p->print((unsigned long)decodedIRData.protocol); p->print(F(" A=0x")); p->print((unsigned long)decodedIRData.address, HEX); p->print(F(" C=0x")); p->println((unsigned long)decodedIRData.command, HEX); }
};
static IRrecv IrReceiver;
`.replace('BZ_IR_TIMER', `uint8_t s = SREG; cli(); bzIrPort = portInputRegister(digitalPinToPort(pin)); bzIrMask = digitalPinToBitMask(pin); bzIrTicks = 255;
    TCCR2A = _BV(WGM21); TCCR2B = _BV(CS21); OCR2A = 99; OCR2B = 50; TCNT2 = 0; TIMSK2 = _BV(OCIE2B); SREG = s;`)

/** The files that this code asks for */
export const shineHeaders = (code: string): Record<string, string> => ({
  ...(/Adafruit_NeoPixel/.test(code) && { 'Adafruit_NeoPixel.h': NEOPIXEL }), ...(/\b(?:SPI|SD|FS)\.h|(?:MFRC522|Adafruit_PCD8544)\.h/.test(code) && { 'SPI.h': SPI }), ...(/LedControl\.h/.test(code) && { 'LedControl.h': LEDCONTROL }),
  ...(/IRremote\.h/.test(code) && { 'IRremote.h': REMOTE, 'IRremote.hpp': REMOTE }),
})
