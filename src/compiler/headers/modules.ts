// Libraries for the keypad, the screen with 16 pins, the stepper motor and the Bluetooth module, for every board.
// Written for Banao with the names people know from the real ones.
import type { EspBoard } from '../boards.ts'

/** A plain int on this board: 16 bits on the Uno, 32 on an ESP */
const INT = `#ifdef BANAO_ESP
#define BZ_INT long
#else
#define BZ_INT int
#endif
`

const KEYPAD = `#pragma once
#include <Arduino.h>
#define makeKeymap(x) ((char *)x)
#define NO_KEY '\\0'
#define LIST_MAX 10
typedef char KeypadEvent;
typedef enum { IDLE, PRESSED, HOLD, RELEASED } KeyState;
struct Key {
  char kchar; int kcode; KeyState kstate; bool stateChanged;
  Key() : kchar(NO_KEY), kcode(-1), kstate(IDLE), stateChanged(false) {}
};
class Keypad {
  char *keys; byte *rowPins, *colPins; byte rows, cols; bool single; unsigned long gap, longPress, last, since; void (*tell)(char);
  void go(byte i, KeyState s) { key[i].kstate = s; key[i].stateChanged = true; if (tell && (!single || i == 0)) tell(key[i].kchar); }
  void next(byte i, bool down) {
    key[i].stateChanged = false;
    switch (key[i].kstate) {
      case IDLE: if (down) { go(i, PRESSED); since = millis(); } break;
      case PRESSED: if (millis() - since > longPress) go(i, HOLD); else if (!down) go(i, RELEASED); break;
      case HOLD: if (!down) go(i, RELEASED); break;
      case RELEASED: go(i, IDLE); break;
    }
  }
public:
  Key key[LIST_MAX];
  Keypad(char *map, byte *row, byte *col, byte nRows, byte nCols) : keys(map), rowPins(row), colPins(col), rows(nRows), cols(nCols), single(false), gap(10), longPress(500), last(0), since(0), tell(0) {}
  void begin(char *map) { keys = map; }
  /** Look at every key. One column at a time goes LOW, and a pressed key pulls its row down with it. */
  bool getKeys() {
    if (millis() - last <= gap) return false;
    last = millis(); bool any = false;
    for (byte i = 0; i < LIST_MAX; i++) if (key[i].kstate == IDLE) key[i] = Key();
    for (byte r = 0; r < rows; r++) pinMode(rowPins[r], INPUT_PULLUP);
    for (byte c = 0; c < cols; c++) {
      pinMode(colPins[c], OUTPUT); digitalWrite(colPins[c], LOW);
      for (byte r = 0; r < rows; r++) {
        bool down = !digitalRead(rowPins[r]); int code = r * cols + c, at = findInList(code);
        if (at < 0 && down) for (byte i = 0; i < LIST_MAX && at < 0; i++) if (key[i].kchar == NO_KEY) { at = i; key[i].kchar = keys[code]; key[i].kcode = code; }
        if (at >= 0) next(at, down);
      }
      digitalWrite(colPins[c], HIGH); pinMode(colPins[c], INPUT);
    }
    for (byte i = 0; i < LIST_MAX; i++) any |= key[i].stateChanged;
    return any;
  }
  char getKey() { single = true; bool any = getKeys(); single = false; return any && key[0].stateChanged && key[0].kstate == PRESSED ? key[0].kchar : NO_KEY; }
  char waitForKey() { char k; while ((k = getKey()) == NO_KEY) delay(1); return k; }
  KeyState getState() { return key[0].kstate; }
  bool keyStateChanged() { return key[0].stateChanged; }
  bool isPressed(char k) { for (byte i = 0; i < LIST_MAX; i++) if (key[i].kchar == k && key[i].kstate == PRESSED && key[i].stateChanged) return true; return false; }
  int findInList(char k) { for (byte i = 0; i < LIST_MAX; i++) if (key[i].kchar == k) return i; return -1; }
  int findInList(int code) { for (byte i = 0; i < LIST_MAX; i++) if (key[i].kcode == code) return i; return -1; }
  byte numKeys() { return LIST_MAX; }
  void setDebounceTime(unsigned long ms) { gap = ms < 1 ? 1 : ms; }
  void setHoldTime(unsigned long ms) { longPress = ms; }
  void addEventListener(void (*f)(char)) { tell = f; }
};
`

const LIQUID = `#pragma once
#include <Arduino.h>
#define LCD_5x8DOTS 0
class LiquidCrystal : public Print {
  uint8_t rs, rw, en, d[8], wide, cols, rows, show, way;
  void put(uint8_t v) { for (uint8_t i = 0; i < (wide ? 8 : 4); i++) digitalWrite(d[i], v >> i & 1); digitalWrite(en, HIGH); delayMicroseconds(1); digitalWrite(en, LOW); delayMicroseconds(100); }
  void send(uint8_t v, uint8_t text) { digitalWrite(rs, text); if (rw != 255) digitalWrite(rw, LOW); if (!wide) put(v >> 4); put(v); }
  void set(uint8_t s, uint8_t w, uint8_t e, uint8_t many, uint8_t a, uint8_t b, uint8_t c, uint8_t f, uint8_t g, uint8_t h, uint8_t i, uint8_t j) {
    uint8_t all[8] = {a, b, c, f, g, h, i, j}; rs = s; rw = w; en = e; wide = many; memcpy(d, all, 8); cols = 16; rows = 1; show = 4; way = 2;
  }
public:
  LiquidCrystal(uint8_t s, uint8_t e, uint8_t d4, uint8_t d5, uint8_t d6, uint8_t d7) { set(s, 255, e, 0, d4, d5, d6, d7, 0, 0, 0, 0); }
  LiquidCrystal(uint8_t s, uint8_t w, uint8_t e, uint8_t d4, uint8_t d5, uint8_t d6, uint8_t d7) { set(s, w, e, 0, d4, d5, d6, d7, 0, 0, 0, 0); }
  LiquidCrystal(uint8_t s, uint8_t e, uint8_t d0, uint8_t d1, uint8_t d2, uint8_t d3, uint8_t d4, uint8_t d5, uint8_t d6, uint8_t d7) { set(s, 255, e, 1, d0, d1, d2, d3, d4, d5, d6, d7); }
  LiquidCrystal(uint8_t s, uint8_t w, uint8_t e, uint8_t d0, uint8_t d1, uint8_t d2, uint8_t d3, uint8_t d4, uint8_t d5, uint8_t d6, uint8_t d7) { set(s, w, e, 1, d0, d1, d2, d3, d4, d5, d6, d7); }
  void begin(uint8_t c, uint8_t r, uint8_t = 0) {
    cols = c; rows = r; pinMode(rs, OUTPUT); pinMode(en, OUTPUT); if (rw != 255) { pinMode(rw, OUTPUT); digitalWrite(rw, LOW); }
    for (uint8_t i = 0; i < (wide ? 8 : 4); i++) pinMode(d[i], OUTPUT);
    delay(50); digitalWrite(rs, LOW); digitalWrite(en, LOW); uint8_t wake = wide ? 0x30 : 3;
    put(wake); delay(5); put(wake); delay(5); put(wake); delay(1); if (!wide) put(2);
    command((wide ? 0x30 : 0x20) | (r > 1 ? 8 : 0)); display(); clear(); command(4 | way);
  }
  void command(uint8_t v) { send(v, LOW); if (v < 4) delay(2); }
  void clear() { command(1); } void home() { command(2); }
  void setCursor(uint8_t c, uint8_t r) { command(0x80 | (uint8_t)(c + (r & 1 ? 0x40 : 0) + (r & 2 ? cols : 0))); }
  void display() { show |= 4; command(8 | show); } void noDisplay() { show &= ~4; command(8 | show); }
  void cursor() { show |= 2; command(8 | show); } void noCursor() { show &= ~2; command(8 | show); }
  void blink() { show |= 1; command(8 | show); } void noBlink() { show &= ~1; command(8 | show); }
  void scrollDisplayLeft() { command(0x18); } void scrollDisplayRight() { command(0x1C); }
  void leftToRight() { way |= 2; command(4 | way); } void rightToLeft() { way &= ~2; command(4 | way); }
  void autoscroll() { way |= 1; command(4 | way); } void noAutoscroll() { way &= ~1; command(4 | way); }
  void createChar(uint8_t n, uint8_t dots[]) { command(0x40 | (n & 7) << 3); for (uint8_t i = 0; i < 8; i++) write(dots[i]); command(0x80); }
  size_t write(uint8_t c) { send(c, HIGH); return 1; }
  using Print::write; size_t write(int c) { return write((uint8_t)c); } size_t write(long c) { return write((uint8_t)c); }
#ifdef BANAO_ESP
  template <class... A> size_t printf(const char *f, A... a) { BzArg v[] = {BzArg(a)..., BzArg(0L)}; bzFormat(*this, f, v, sizeof...(a)); return 0; }
#endif
};
`

const STEPPER = `#pragma once
#include <Arduino.h>
${INT}class Stepper {
  uint8_t pins[4], many; BZ_INT turn, at; unsigned long gap, last;
  void hold(uint8_t s) {
    static const uint8_t FOUR[4] = {0b0101, 0b0110, 0b1010, 0b1001}, TWO[4] = {0b10, 0b11, 0b01, 0b00};
    for (uint8_t i = 0; i < many; i++) digitalWrite(pins[i], (many == 4 ? FOUR[s] : TWO[s]) >> i & 1);
  }
  void set(BZ_INT steps, uint8_t n) { turn = steps; many = n; at = 0; gap = 0; last = 0; for (uint8_t i = 0; i < n; i++) pinMode(pins[i], OUTPUT); }
public:
  Stepper(BZ_INT steps, uint8_t a, uint8_t b) { pins[0] = a; pins[1] = b; set(steps, 2); }
  Stepper(BZ_INT steps, uint8_t a, uint8_t b, uint8_t c, uint8_t d) { pins[0] = a; pins[1] = b; pins[2] = c; pins[3] = d; set(steps, 4); }
  /** Turns a minute */
  void setSpeed(long rpm) { gap = rpm > 0 ? 60000000UL / turn / rpm : 0; }
  /** Waits until all the steps are done. Below 0 turns the other way. */
  void step(BZ_INT n) {
    bool back = n < 0; BZ_INT left = back ? -n : n;
    while (left > 0) {
      unsigned long now = micros(); if (now - last < gap) continue;
      last = now; at = back ? (at ? at : turn) - 1 : at + 1 == turn ? 0 : at + 1; left--; hold(at & 3);
    }
  }
  int version() { return 5; }
};
`

/** The bits are made and read by the program itself, so any two pins will do */
const SOFT = `#include <Arduino.h>
class SoftwareSerial : public Stream {
  uint8_t rx, tx, buf[64]; volatile uint8_t head, tail; bool flip, lost; uint16_t span; SoftwareSerial *next;
  static SoftwareSerial *first;
  volatile uint8_t *in, *out; uint8_t inBit, outBit;
#ifdef BANAO_ESP
  void pick(uint8_t p) { BZ8(0xD0) = p; }
#else
  void pick(uint8_t) {}
#endif
  void take() {
    volatile uint8_t *from = in; uint8_t mask = inBit, on = flip ? 0 : mask, v = 0; uint16_t gap = span - 4;
    pick(rx); if ((*from & mask) == on) return;
    if (span > 40) _delay_loop_2(span / 2 - 18);
    for (uint8_t i = 0; i < 8; i++) { _delay_loop_2(gap); v >>= 1; if ((*from & mask) == on) v |= 0x80; }
    uint8_t to = (head + 1) & 63; if (to != tail) { buf[head] = v; head = to; } else lost = true;
    _delay_loop_2(gap);
  }
  void set(uint8_t r, uint8_t t, bool f) { rx = r; tx = t; flip = f; }
public:
  SoftwareSerial() : head(0), tail(0), lost(false), span(0), next(0) { set(255, 255, false); }
  SoftwareSerial(uint8_t r, uint8_t t, bool f = false) : head(0), tail(0), lost(false), span(0), next(0) { set(r, t, f); }
  static void look() {
#ifdef BANAO_ESP
    for (SoftwareSerial *s = first; s; s = s->next) s->take();
#else
    if (first) first->take();
#endif
  }
  void begin(long speed) {
    if (rx == 255 || speed < 300) return;
    span = F_CPU / speed / 4; digitalWrite(tx, flip ? LOW : HIGH); pinMode(tx, OUTPUT); pinMode(rx, flip ? INPUT : INPUT_PULLUP);
#ifdef BANAO_ESP
    in = (volatile uint8_t *)0xD3; out = (volatile uint8_t *)0xD2; inBit = outBit = 1;
#else
    in = portInputRegister(digitalPinToPort(rx)); inBit = digitalPinToBitMask(rx); out = portOutputRegister(digitalPinToPort(tx)); outBit = digitalPinToBitMask(tx);
#endif
    delay(1); listen();
  }
  void begin(long speed, long) { begin(speed); }
  void begin(long speed, long, long r, long t) { if (r >= 0) rx = r; if (t >= 0) tx = t; begin(speed); }
  bool listen() {
    if (!span) return false;
#ifdef BANAO_ESP
    bool in_ = false; for (SoftwareSerial *s = first; s; s = s->next) in_ |= s == this; if (!in_) { next = first; first = this; }
    bzAttach(rx, look, flip ? RISING : FALLING); return true;
#else
    if (first == this || !digitalPinToPCICR(rx)) return false; // on a Mega not every pin can listen
    if (first) first->stopListening(); first = this; head = tail = 0; lost = false;
    *digitalPinToPCICR(rx) |= _BV(digitalPinToPCICRbit(rx)); *digitalPinToPCMSK(rx) |= _BV(digitalPinToPCMSKbit(rx)); return true;
#endif
  }
  bool stopListening() {
#ifdef BANAO_ESP
    bzDetach(rx); return true;
#else
    if (first != this) return false; *digitalPinToPCMSK(rx) &= ~_BV(digitalPinToPCMSKbit(rx)); first = 0; return true;
#endif
  }
  bool isListening() {
#ifdef BANAO_ESP
    return span != 0;
#else
    return first == this;
#endif
  }
  void end() { if (rx != 255) stopListening(); }
  bool overflow() { bool l = lost; lost = false; return l; }
  int available() { return (head - tail) & 63; }
  int read() { if (head == tail) return -1; uint8_t v = buf[tail]; tail = (tail + 1) & 63; return v; }
  int peek() { return head == tail ? -1 : buf[tail]; }
  void flush() {}
  size_t write(uint8_t v) {
    if (!span) return 0;
    uint8_t s = SREG; cli(); pick(tx);
    volatile uint8_t *to = out; uint8_t rest = *to & ~outBit, high = flip ? rest : rest | outBit, low = flip ? rest | outBit : rest; uint16_t gap = span - 3;
    *to = low; for (uint8_t i = 0; i < 8; i++) { _delay_loop_2(gap); if (v & 1) *to = high; else *to = low; v >>= 1; }
    _delay_loop_2(gap); *to = high; SREG = s; _delay_loop_2(span); return 1;
  }
  using Print::write; size_t write(int c) { return write((uint8_t)c); } size_t write(long c) { return write((uint8_t)c); }
  operator bool() { return true; }
#ifdef BANAO_ESP
  template <class... A> size_t printf(const char *f, A... a) { BzArg v[] = {BzArg(a)..., BzArg(0L)}; bzFormat(*this, f, v, sizeof...(a)); return 0; }
#endif
};
SoftwareSerial *SoftwareSerial::first = 0;
#ifndef BANAO_ESP
ISR(PCINT0_vect) { SoftwareSerial::look(); }
ISR(PCINT1_vect, ISR_ALIASOF(PCINT0_vect));
ISR(PCINT2_vect, ISR_ALIASOF(PCINT0_vect));
#endif
`
const SOFTWARE = `#pragma once
#define SWSERIAL_8N1 6
${SOFT}`

/** An ESP32 has two more serial ports, which can use almost any pins. The C3 has one. */
export const usesPorts = (code: string) => /\bSerial[12]\b/.test(code)
const PORT_PINS: Partial<Record<EspBoard, string[]>> = { esp32s3: ['15, 16', '19, 20'], esp32c3: ['18, 19'] }
export const ports = (board: EspBoard) => { const [one, two] = PORT_PINS[board] ?? ['26, 27', '16, 17']; return `#ifndef BZ_PORTS
#define BZ_PORTS
#include "SoftwareSerial.h"
static SoftwareSerial bzSerial1(${one});
#define Serial1 bzSerial1
${two ? `static SoftwareSerial bzSerial2(${two});\n#define Serial2 bzSerial2\n` : ''}#endif
` }

/** The files that this code asks for */
export const moduleHeaders = (code: string): Record<string, string> => ({
  ...(/Keypad\.h/.test(code) && { 'Keypad.h': KEYPAD }), ...(/LiquidCrystal\.h/.test(code) && { 'LiquidCrystal.h': LIQUID }),
  ...(/Stepper\.h/.test(code) && { 'Stepper.h': STEPPER }), ...((/SoftwareSerial\.h/.test(code) || usesPorts(code)) && { 'SoftwareSerial.h': SOFTWARE }),
})
