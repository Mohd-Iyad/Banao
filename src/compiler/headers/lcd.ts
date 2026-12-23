// The library for the two-line screen, for every board. Written for Banao with the names people know from LiquidCrystal_I2C.
export const LCD = `#pragma once
#include <Arduino.h>
#include <Wire.h>
class LiquidCrystal_I2C : public Print {
  uint8_t addr, cols, rows, lamp, show, home_;
  void put(uint8_t v) { Wire.beginTransmission(addr); Wire.write((uint8_t)(v | lamp)); Wire.endTransmission(); }
  void half(uint8_t v) { put(v | 4); put(v); }
  void send(uint8_t v, uint8_t text) { half((v & 0xF0) | text); half((uint8_t)(v << 4) | text); }
  void order(uint8_t v) { send(v, 0); if (v < 4) delay(2); }
public:
  LiquidCrystal_I2C(uint8_t a, uint8_t c, uint8_t r) : addr(a), cols(c), rows(r), lamp(0), show(4), home_(6) {}
  void init() {
    Wire.begin(); delay(50); put(0);
    half(0x30); delay(5); half(0x30); delay(5); half(0x30); delay(1); half(0x20);
    order(rows > 1 ? 0x28 : 0x20); order(0x08 | show); clear(); order(home_);
  }
  void begin() { init(); }
  void clear() { order(1); } void home() { order(2); }
  void setCursor(uint8_t c, uint8_t r) { order(0x80 | (uint8_t)(c + (r & 1 ? 0x40 : 0) + (r & 2 ? cols : 0))); }
  void backlight() { lamp = 8; put(0); } void noBacklight() { lamp = 0; put(0); }
  void display() { show |= 4; order(0x08 | show); } void noDisplay() { show &= ~4; order(0x08 | show); }
  void cursor() { show |= 2; order(0x08 | show); } void noCursor() { show &= ~2; order(0x08 | show); }
  void blink() { show |= 1; order(0x08 | show); } void noBlink() { show &= ~1; order(0x08 | show); }
  void scrollDisplayLeft() { order(0x18); } void scrollDisplayRight() { order(0x1C); }
  void createChar(uint8_t n, uint8_t rows_[]) { order(0x40 | (n & 7) << 3); for (uint8_t i = 0; i < 8; i++) send(rows_[i], 1); order(0x80); }
  size_t write(uint8_t c) { send(c, 1); return 1; }
#ifdef BANAO_ESP
  template <class... A> size_t printf(const char *f, A... a) { BzArg v[] = {BzArg(a)..., BzArg(0L)}; bzFormat(*this, f, v, sizeof...(a)); return 0; }
#endif
  using Print::write; size_t write(int c) { return write((uint8_t)c); } size_t write(long c) { return write((uint8_t)c); }
};
`
