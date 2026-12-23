// Libraries for the clock, the display with four digits, the card reader and the tilt sensor, for every board.
// Written for Banao with the names people know from the real ones.

const CLOCK = `#pragma once
#include <Arduino.h>
#include <Wire.h>
#define SECONDS_PER_DAY 86400L
#define SECONDS_FROM_1970_TO_2000 946684800UL
static const uint8_t bzMonths[] PROGMEM = {31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31};
static const char bzMonthNames[] PROGMEM = "JanFebMarAprMayJunJulAugSepOctNovDec", bzDayNames[] PROGMEM = "SunMonTueWedThuFriSat";
class TimeSpan {
  int32_t s;
public:
  TimeSpan(int32_t seconds = 0) : s(seconds) {}
  TimeSpan(int16_t d, int8_t h, int8_t m, int8_t sec) : s(d * 86400L + h * 3600L + m * 60L + sec) {}
  int16_t days() const { return s / 86400L; } int8_t hours() const { return s / 3600 % 24; } int8_t minutes() const { return s / 60 % 60; } int8_t seconds() const { return s % 60; }
  int32_t totalseconds() const { return s; }
  TimeSpan operator+(const TimeSpan &o) const { return TimeSpan(s + o.s); } TimeSpan operator-(const TimeSpan &o) const { return TimeSpan(s - o.s); }
};
class DateTime {
  uint8_t y, mo, d, h, mi, s;
  static uint8_t two(const char *p) { return (*p >= '0' && *p <= '9' ? (*p - '0') * 10 : 0) + p[1] - '0'; }
  static uint8_t length(uint8_t m, uint8_t y) { return pgm_read_byte(bzMonths + m - 1) + (m == 2 && y % 4 == 0); }
  void words(const char *date, const char *time) {
    y = two(date + 9); mo = 1; for (uint8_t i = 0; i < 12; i++) if (!strncmp_P(date, bzMonthNames + i * 3, 3)) mo = i + 1;
    d = two(date + 4); h = two(time); mi = two(time + 3); s = two(time + 6);
  }
  uint16_t days() const { uint16_t n = d; for (uint8_t i = 1; i < mo; i++) n += length(i, y); return n + 365U * y + (y + 3) / 4 - 1; }
  static void name(char *to, const char *from, uint8_t i) { memcpy_P(to, from + i * 3, 3); }
public:
  enum timestampOpt { TIMESTAMP_FULL, TIMESTAMP_TIME, TIMESTAMP_DATE };
  DateTime(uint32_t t = SECONDS_FROM_1970_TO_2000) {
    t -= SECONDS_FROM_1970_TO_2000; s = t % 60; t /= 60; mi = t % 60; t /= 60; h = t % 24; uint16_t n = t / 24;
    for (y = 0;; y++) { uint16_t all = 365 + (y % 4 == 0); if (n < all) break; n -= all; }
    for (mo = 1; mo < 12; mo++) { uint8_t all = length(mo, y); if (n < all) break; n -= all; }
    d = n + 1;
  }
  DateTime(uint16_t year, uint8_t month, uint8_t day, uint8_t hour = 0, uint8_t min = 0, uint8_t sec = 0) : y(year >= 2000 ? year - 2000 : year), mo(month), d(day), h(hour), mi(min), s(sec) {}
  DateTime(const char *date, const char *time) { words(date, time); }
  DateTime(const __FlashStringHelper *date, const __FlashStringHelper *time) { char a[12], b[9]; memcpy_P(a, date, 11); memcpy_P(b, time, 8); words(a, b); }
  bool isValid() const { return y < 100 && mo && mo < 13 && d && d <= length(mo, y) && h < 24 && mi < 60 && s < 60; }
  uint16_t year() const { return 2000U + y; } uint8_t month() const { return mo; } uint8_t day() const { return d; }
  uint8_t hour() const { return h; } uint8_t minute() const { return mi; } uint8_t second() const { return s; }
  uint8_t twelveHour() const { return h % 12 ? h % 12 : 12; } uint8_t isPM() const { return h >= 12; }
  uint8_t dayOfTheWeek() const { return (days() + 6) % 7; }
  uint32_t secondstime() const { return days() * 86400UL + h * 3600UL + mi * 60UL + s; }
  uint32_t unixtime() const { return secondstime() + SECONDS_FROM_1970_TO_2000; }
  /** Puts the time in place of the letters: "hh:mm:ss DD.MM.YYYY" */
  char *toString(char *f) const {
    bool half = strstr_P(f, PSTR("AP")) || strstr_P(f, PSTR("ap")); uint8_t hh = half ? twelveHour() : h;
    for (char *p = f; *p; p++) {
      uint8_t v; char c = *p;
      if (c == 'D' && p[1] == 'D' && p[2] == 'D') { name(p, bzDayNames, dayOfTheWeek()); p += 2; continue; }
      if (c == 'M' && p[1] == 'M' && p[2] == 'M') { name(p, bzMonthNames, mo - 1); p += 2; continue; }
      if ((c == 'A' || c == 'a') && (p[1] == 'P' || p[1] == 'p')) { p[0] = isPM() ? c + 15 : c; p[1] = c == 'A' ? 'M' : 'm'; p++; continue; }
      if (c != p[1]) continue;
      if (c == 'h') v = hh; else if (c == 'm') v = mi; else if (c == 's') v = s; else if (c == 'D') v = d; else if (c == 'M') v = mo;
      else if (c == 'Y') { if (p[2] == 'Y' && p[3] == 'Y') { *p++ = '2'; *p++ = '0'; } v = y; } else continue;
      *p++ = '0' + v / 10; *p = '0' + v % 10;
    }
    return f;
  }
  String timestamp(timestampOpt o = TIMESTAMP_FULL) const { char t[20] = "YYYY-MM-DDThh:mm:ss"; if (o == TIMESTAMP_DATE) t[10] = 0; toString(t); return String(o == TIMESTAMP_TIME ? t + 11 : t); }
  DateTime operator+(const TimeSpan &t) const { return DateTime(unixtime() + t.totalseconds()); } DateTime operator-(const TimeSpan &t) const { return DateTime(unixtime() - t.totalseconds()); }
  TimeSpan operator-(const DateTime &o) const { return TimeSpan((int32_t)(unixtime() - o.unixtime())); }
  bool operator<(const DateTime &o) const { return unixtime() < o.unixtime(); } bool operator>(const DateTime &o) const { return o < *this; } bool operator==(const DateTime &o) const { return unixtime() == o.unixtime(); }
  bool operator<=(const DateTime &o) const { return !(o < *this); } bool operator>=(const DateTime &o) const { return !(*this < o); } bool operator!=(const DateTime &o) const { return !(*this == o); }
};
class BzClock {
protected:
  TwoWire *wire;
  static uint8_t pack(uint8_t v) { return v + 6 * (v / 10); } static uint8_t unpack(uint8_t v) { return v - 6 * (v >> 4); }
  uint8_t look(uint8_t at) { wire->beginTransmission((uint8_t)0x68); wire->write(at); wire->endTransmission(); wire->requestFrom((uint8_t)0x68, (uint8_t)1); return wire->read(); }
  void put(uint8_t at, uint8_t v) { wire->beginTransmission((uint8_t)0x68); wire->write(at); wire->write(v); wire->endTransmission(); }
public:
  BzClock() : wire(&Wire) {}
  bool begin(TwoWire *w = &Wire) { wire = w; wire->begin(); wire->beginTransmission((uint8_t)0x68); return wire->endTransmission() == 0; }
  void adjust(const DateTime &t) {
    uint8_t w = t.dayOfTheWeek(), all[] = {0, pack(t.second()), pack(t.minute()), pack(t.hour()), (uint8_t)(w ? w : 7), pack(t.day()), pack(t.month()), pack(t.year() - 2000)};
    wire->beginTransmission((uint8_t)0x68); wire->write(all, sizeof all); wire->endTransmission();
  }
  DateTime now() {
    uint8_t v[7]; wire->beginTransmission((uint8_t)0x68); wire->write((uint8_t)0); wire->endTransmission(); wire->requestFrom((uint8_t)0x68, (uint8_t)7);
    for (uint8_t i = 0; i < 7; i++) v[i] = wire->read();
    return DateTime(2000U + unpack(v[6]), unpack(v[5] & 0x7F), unpack(v[4]), unpack(v[2]), unpack(v[1]), unpack(v[0] & 0x7F));
  }
};
class RTC_DS1307 : public BzClock { public: uint8_t isrunning() { return !(look(0) >> 7); } };
enum Ds3231SqwPinMode { DS3231_OFF = 0x1C, DS3231_SquareWave1Hz = 0x00, DS3231_SquareWave1kHz = 0x08, DS3231_SquareWave4kHz = 0x10, DS3231_SquareWave8kHz = 0x18 };
enum Ds3231Alarm1Mode { DS3231_A1_PerSecond = 0x0F, DS3231_A1_Second = 0x0E, DS3231_A1_Minute = 0x0C, DS3231_A1_Hour = 0x08, DS3231_A1_Date = 0x00, DS3231_A1_Day = 0x10 };
enum Ds3231Alarm2Mode { DS3231_A2_PerMinute = 0x7, DS3231_A2_Minute = 0x6, DS3231_A2_Hour = 0x4, DS3231_A2_Date = 0x0, DS3231_A2_Day = 0x8 };
class RTC_DS3231 : public BzClock {
  void flip(uint8_t at, uint8_t bits, bool on) { uint8_t v = look(at); put(at, on ? v | bits : v & ~bits); }
  /** Minute, hour and day are the same in both alarms. The top bit of each says that it does not matter. */
  bool alarm(uint8_t at, const DateTime &t, uint8_t mode, bool day, uint8_t bit) {
    if (!(look(0x0E) & 4)) return false;
    uint8_t w = t.dayOfTheWeek();
    put(at, pack(t.minute()) | (mode & 1) << 7); put(at + 1, pack(t.hour()) | (mode & 2) << 6); put(at + 2, (day ? 0x40 | (w ? w : 7) : pack(t.day())) | (mode & 4) << 5);
    flip(0x0E, bit, true); return true;
  }
public:
  /** Says no while SQW gives a square wave */
  bool setAlarm1(const DateTime &t, Ds3231Alarm1Mode m) { if (!(look(0x0E) & 4)) return false; put(7, pack(t.second()) | (m & 1) << 7); return alarm(8, t, m >> 1 & 7, m & 0x10, 1); }
  bool setAlarm2(const DateTime &t, Ds3231Alarm2Mode m) { return alarm(0x0B, t, m & 7, m & 8, 2); }
  void disableAlarm(uint8_t n) { flip(0x0E, 1 << (n - 1), false); } void clearAlarm(uint8_t n) { flip(0x0F, 1 << (n - 1), false); }
  bool alarmFired(uint8_t n) { return look(0x0F) >> (n - 1) & 1; }
  Ds3231SqwPinMode readSqwPinMode() { uint8_t m = look(0x0E) & 0x1C; return m & 4 ? DS3231_OFF : (Ds3231SqwPinMode)m; }
  void writeSqwPinMode(Ds3231SqwPinMode m) { put(0x0E, (look(0x0E) & ~0x1C) | m); }
  void enable32K() { flip(0x0F, 8, true); } void disable32K() { flip(0x0F, 8, false); } bool isEnabled32K() { return look(0x0F) >> 3 & 1; }
  bool lostPower() { return look(0x0F) >> 7; }
  void adjust(const DateTime &t) { BzClock::adjust(t); put(0x0F, look(0x0F) & 0x7F); }
  float getTemperature() { return (int8_t)look(0x11) + (look(0x12) >> 6) * 0.25f; }
};
/** Counts with the board's own clock, so it forgets the time without power */
class RTC_Millis {
  uint32_t from, at;
public:
  void begin(const DateTime &t) { adjust(t); } void adjust(const DateTime &t) { at = millis(); from = t.unixtime(); }
  DateTime now() { uint32_t s = (millis() - at) / 1000; from += s; at += s * 1000; return DateTime(from); }
};
`

const DIGITS = `#pragma once
#include <Arduino.h>
#define SEG_A 1
#define SEG_B 2
#define SEG_C 4
#define SEG_D 8
#define SEG_E 16
#define SEG_F 32
#define SEG_G 64
#define SEG_DP 128
#define DEFAULT_BIT_DELAY 100
static const uint8_t bzDigitBars[] PROGMEM = {0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7D, 0x07, 0x7F, 0x6F, 0x77, 0x7C, 0x39, 0x5E, 0x79, 0x71};
class TM1637Display {
  uint8_t clk, dio, level; unsigned gap;
  void rest() { delayMicroseconds(gap); }
  /** A wire is let go to be HIGH, and pulled to be LOW */
  void go(uint8_t pin, bool high) { pinMode(pin, high ? INPUT : OUTPUT); rest(); }
  void start() { go(dio, false); } void stop() { go(dio, false); go(clk, true); go(dio, true); }
  bool send(uint8_t b) {
    for (uint8_t i = 0; i < 8; i++) { go(clk, false); go(dio, b >> i & 1); go(clk, true); }
    go(clk, false); go(dio, true); go(clk, true); bool heard = !digitalRead(dio); if (heard) pinMode(dio, OUTPUT); rest(); go(clk, false); return heard;
  }
  void number(int32_t n, uint8_t base, uint8_t dots, bool zeros, uint8_t len, uint8_t pos) {
    uint8_t all[4]; bool minus = base == 10 && n < 0; uint32_t v = minus ? -n : n; if (len > 4) len = 4;
    for (int8_t i = len - 1; i >= 0; i--) {
      uint8_t d = v % base; bool blank = !v && !zeros && i < len - 1;
      if (blank && minus) { all[i] = SEG_G; minus = false; } else all[i] = blank ? 0 : encodeDigit(d);
      v /= base;
    }
    for (uint8_t i = 0; i < len; i++, dots <<= 1) all[i] |= dots & 128;
    setSegments(all, len, pos);
  }
public:
  TM1637Display(uint8_t c, uint8_t d, unsigned int wait = DEFAULT_BIT_DELAY) : clk(c), dio(d), level(0), gap(wait) { pinMode(c, INPUT); pinMode(d, INPUT); digitalWrite(c, LOW); digitalWrite(d, LOW); }
  /** How bright, from 0 to 7. It shows with the next number, and as with the real one, the display is dark without it. */
  void setBrightness(uint8_t b, bool on = true) { level = (b & 7) | (on ? 8 : 0); }
  void setSegments(const uint8_t s[], uint8_t len = 4, uint8_t pos = 0) {
    start(); send(0x40); stop(); start(); send(0xC0 | (pos & 3)); for (uint8_t i = 0; i < len; i++) send(s[i]); stop(); start(); send(0x80 | (level & 15)); stop();
  }
  void clear() { const uint8_t none[4] = {0, 0, 0, 0}; setSegments(none); }
  void showNumberDec(long n, bool zeros = false, uint8_t len = 4, uint8_t pos = 0) { number(n, 10, 0, zeros, len, pos); }
  void showNumberDecEx(long n, uint8_t dots = 0, bool zeros = false, uint8_t len = 4, uint8_t pos = 0) { number(n, 10, dots, zeros, len, pos); }
  void showNumberHexEx(uint16_t n, uint8_t dots = 0, bool zeros = false, uint8_t len = 4, uint8_t pos = 0) { number(n, 16, dots, zeros, len, pos); }
  uint8_t encodeDigit(uint8_t d) { return pgm_read_byte(bzDigitBars + (d & 15)); }
};
`

const CARDS = `#pragma once
#include <Arduino.h>
#include <SPI.h>
class MFRC522 {
  uint8_t cs, rst;
  void open() { SPI.beginTransaction(SPISettings(4000000, MSBFIRST, SPI_MODE0)); digitalWrite(cs, LOW); } void close() { digitalWrite(cs, HIGH); SPI.endTransaction(); }
public:
  static const uint8_t UNUSED_PIN = 255;
  enum StatusCode : uint8_t { STATUS_OK, STATUS_ERROR, STATUS_COLLISION, STATUS_TIMEOUT, STATUS_NO_ROOM, STATUS_INTERNAL_ERROR, STATUS_INVALID, STATUS_CRC_WRONG, STATUS_MIFARE_NACK = 0xFF };
  enum PICC_Type : uint8_t { PICC_TYPE_UNKNOWN, PICC_TYPE_ISO_14443_4, PICC_TYPE_ISO_18092, PICC_TYPE_MIFARE_MINI, PICC_TYPE_MIFARE_1K, PICC_TYPE_MIFARE_4K, PICC_TYPE_MIFARE_UL };
  enum PICC_Command : uint8_t { PICC_CMD_REQA = 0x26, PICC_CMD_WUPA = 0x52, PICC_CMD_HLTA = 0x50, PICC_CMD_MF_AUTH_KEY_A = 0x60, PICC_CMD_MF_AUTH_KEY_B = 0x61, PICC_CMD_MF_READ = 0x30, PICC_CMD_MF_WRITE = 0xA0 };
  enum PCD_Register : uint8_t { CommandReg = 0x02, ComIEnReg = 0x04, DivIEnReg = 0x06, ComIrqReg = 0x08, DivIrqReg = 0x0A, ErrorReg = 0x0C, Status1Reg = 0x0E, Status2Reg = 0x10, FIFODataReg = 0x12, FIFOLevelReg = 0x14, ControlReg = 0x18, BitFramingReg = 0x1A, ModeReg = 0x22, TxControlReg = 0x28, TxASKReg = 0x2A, CRCResultRegH = 0x42, CRCResultRegL = 0x44, VersionReg = 0x6E };
  enum PCD_Command : uint8_t { PCD_Idle, PCD_CalcCRC = 3, PCD_Transceive = 12, PCD_MFAuthent = 14, PCD_SoftReset };
  typedef struct { uint8_t size, uidByte[10], sak; } Uid;
  typedef struct { uint8_t keyByte[6]; } MIFARE_Key;
  Uid uid;
  MFRC522(uint8_t ss = SS, uint8_t reset = UNUSED_PIN) : cs(ss), rst(reset), uid() {}

  void PCD_WriteRegister(PCD_Register r, uint8_t v) { open(); SPI.transfer((uint8_t)r); SPI.transfer(v); close(); }
  uint8_t PCD_ReadRegister(PCD_Register r) { open(); SPI.transfer((uint8_t)(0x80 | r)); uint8_t v = SPI.transfer((uint8_t)0); close(); return v; }
  void PCD_SetRegisterBitMask(PCD_Register r, uint8_t m) { PCD_WriteRegister(r, PCD_ReadRegister(r) | m); } void PCD_ClearRegisterBitMask(PCD_Register r, uint8_t m) { PCD_WriteRegister(r, PCD_ReadRegister(r) & ~m); }
  void PCD_Init() {
    pinMode(cs, OUTPUT); digitalWrite(cs, HIGH);
    if (rst != UNUSED_PIN) { pinMode(rst, OUTPUT); digitalWrite(rst, LOW); delayMicroseconds(10); digitalWrite(rst, HIGH); delay(5); }
    PCD_Reset(); PCD_WriteRegister(TxASKReg, 0x40); PCD_WriteRegister(ModeReg, 0x3D); PCD_AntennaOn();
  }
  void PCD_Init(uint8_t ss, uint8_t reset) { cs = ss; rst = reset; PCD_Init(); }
  void PCD_Reset() { PCD_WriteRegister(CommandReg, PCD_SoftReset); delay(1); }
  void PCD_AntennaOn() { PCD_SetRegisterBitMask(TxControlReg, 3); } void PCD_AntennaOff() { PCD_ClearRegisterBitMask(TxControlReg, 3); }
  void PCD_DumpVersionToSerial() { uint8_t v = PCD_ReadRegister(VersionReg); Serial.print(F("Firmware Version: 0x")); Serial.print(v, HEX); Serial.println(v == 0x92 ? F(" = v2.0") : F(" = (unknown)")); if (!v || v == 0xFF) Serial.println(F("WARNING: Communication failure, is the MFRC522 properly connected?")); }
  bool PCD_PerformSelfTest() { return PCD_ReadRegister(VersionReg) == 0x92; }

  /** Send some bytes to the card and wait for its answer */
  StatusCode talk(uint8_t command, uint8_t done, const uint8_t *out, uint8_t n, uint8_t *back = 0, uint8_t *room = 0, uint8_t *lastBits = 0) {
    PCD_WriteRegister(CommandReg, PCD_Idle); PCD_WriteRegister(ComIrqReg, 0x7F); PCD_WriteRegister(FIFOLevelReg, 0x80);
    open(); SPI.transfer((uint8_t)FIFODataReg); for (uint8_t i = 0; i < n; i++) SPI.transfer(out[i]); close();
    uint8_t bits = lastBits ? *lastBits : 0; PCD_WriteRegister(BitFramingReg, bits); PCD_WriteRegister(CommandReg, command); if (command == PCD_Transceive) PCD_WriteRegister(BitFramingReg, 0x80 | bits);
    for (uint8_t i = 0;; i++) { delayMicroseconds(i < 3 ? 250 : 1000); uint8_t q = PCD_ReadRegister(ComIrqReg); if (q & done) break; if ((q & 1) || i > 40) return STATUS_TIMEOUT; }
    if (back && room) {
      uint8_t got = PCD_ReadRegister(FIFOLevelReg); if (got > *room) return STATUS_NO_ROOM; *room = got; if (lastBits) *lastBits = PCD_ReadRegister(ControlReg) & 7;
      for (uint8_t i = 0; i < got; i++) back[i] = PCD_ReadRegister(FIFODataReg);
    }
    return STATUS_OK;
  }
  StatusCode PCD_TransceiveData(uint8_t *out, uint8_t n, uint8_t *back, uint8_t *room, uint8_t *lastBits = 0, uint8_t = 0, bool = false) { return talk(PCD_Transceive, 0x30, out, n, back, room, lastBits); }
  StatusCode PCD_CalculateCRC(uint8_t *p, uint8_t n, uint8_t *to) {
    uint16_t c = 0x6363; while (n--) { uint8_t b = *p++ ^ (uint8_t)c; b ^= b << 4; c = (c >> 8) ^ ((uint16_t)b << 8) ^ ((uint16_t)b << 3) ^ (b >> 4); }
    to[0] = c; to[1] = c >> 8; return STATUS_OK;
  }
  StatusCode PICC_RequestA(uint8_t *back, uint8_t *room) { return wake(PICC_CMD_REQA, back, room); } StatusCode PICC_WakeupA(uint8_t *back, uint8_t *room) { return wake(PICC_CMD_WUPA, back, room); }
  StatusCode wake(uint8_t command, uint8_t *back, uint8_t *room) { uint8_t bits = 7; StatusCode s = talk(PCD_Transceive, 0x30, &command, 1, back, room, &bits); return s != STATUS_OK ? s : *room != 2 || bits ? STATUS_ERROR : STATUS_OK; }
  StatusCode PICC_Select(Uid *u, uint8_t = 0) {
    uint8_t b[9] = {0x93, 0x20}, room = 5, sak[3]; StatusCode s = talk(PCD_Transceive, 0x30, b, 2, b + 2, &room); if (s != STATUS_OK) return s; if (room != 5 || (b[2] ^ b[3] ^ b[4] ^ b[5]) != b[6]) return STATUS_ERROR;
    b[1] = 0x70; PCD_CalculateCRC(b, 7, b + 7); room = 3; s = talk(PCD_Transceive, 0x30, b, 9, sak, &room); if (s != STATUS_OK) return s;
    u->size = 4; memcpy(u->uidByte, b + 2, 4); u->sak = sak[0]; return STATUS_OK;
  }
  bool PICC_IsNewCardPresent() { uint8_t b[2], room = 2; PCD_StopCrypto1(); return PICC_RequestA(b, &room) == STATUS_OK; }
  bool PICC_ReadCardSerial() { return PICC_Select(&uid) == STATUS_OK; }
  /** The card sleeps until it is taken away and held here again */
  StatusCode PICC_HaltA() { uint8_t b[4] = {PICC_CMD_HLTA, 0}; PCD_CalculateCRC(b, 2, b + 2); return talk(PCD_Transceive, 0x30, b, 4) == STATUS_TIMEOUT ? STATUS_OK : STATUS_ERROR; }
  StatusCode PCD_Authenticate(uint8_t command, uint8_t block, MIFARE_Key *key, Uid *u) { uint8_t b[12] = {command, block}; memcpy(b + 2, key->keyByte, 6); memcpy(b + 8, u->uidByte + u->size - 4, 4); return talk(PCD_MFAuthent, 0x10, b, 12); }
  void PCD_StopCrypto1() { PCD_ClearRegisterBitMask(Status2Reg, 8); }
  StatusCode MIFARE_Read(uint8_t block, uint8_t *to, uint8_t *room) {
    if (!to || *room < 18) return STATUS_NO_ROOM; uint8_t b[4] = {PICC_CMD_MF_READ, block}, sum[2]; PCD_CalculateCRC(b, 2, b + 2); StatusCode s = talk(PCD_Transceive, 0x30, b, 4, to, room); if (s != STATUS_OK) return s;
    if (*room != 18) return STATUS_MIFARE_NACK; PCD_CalculateCRC(to, 16, sum); return sum[0] == to[16] && sum[1] == to[17] ? STATUS_OK : STATUS_CRC_WRONG;
  }
  StatusCode MIFARE_Write(uint8_t block, uint8_t *from, uint8_t n) { if (n < 16) return STATUS_INVALID; uint8_t b[18] = {PICC_CMD_MF_WRITE, block}; StatusCode s = say(b, 2); if (s != STATUS_OK) return s; memcpy(b, from, 16); return say(b, 16); }
  StatusCode say(uint8_t *b, uint8_t n) { uint8_t back, room = 1; PCD_CalculateCRC(b, n, b + n); StatusCode s = talk(PCD_Transceive, 0x30, b, n + 2, &back, &room); return s != STATUS_OK ? s : (back & 15) == 10 ? STATUS_OK : STATUS_MIFARE_NACK; }

  static PICC_Type PICC_GetType(uint8_t sak) { switch (sak & 0x7F) { case 9: return PICC_TYPE_MIFARE_MINI; case 8: return PICC_TYPE_MIFARE_1K; case 0x18: return PICC_TYPE_MIFARE_4K; case 0: return PICC_TYPE_MIFARE_UL; case 0x20: return PICC_TYPE_ISO_14443_4; } return PICC_TYPE_UNKNOWN; }
  static const __FlashStringHelper *PICC_GetTypeName(PICC_Type t) { return t == PICC_TYPE_MIFARE_1K ? F("MIFARE 1KB") : t == PICC_TYPE_MIFARE_4K ? F("MIFARE 4KB") : t == PICC_TYPE_MIFARE_MINI ? F("MIFARE Mini, 320 bytes") : t == PICC_TYPE_MIFARE_UL ? F("MIFARE Ultralight or Ultralight C") : F("Unknown type"); }
  static const __FlashStringHelper *GetStatusCodeName(StatusCode s) { return s == STATUS_OK ? F("Success.") : s == STATUS_TIMEOUT ? F("Timeout in communication.") : s == STATUS_NO_ROOM ? F("A buffer is not big enough.") : s == STATUS_CRC_WRONG ? F("The CRC_A does not match.") : s == STATUS_MIFARE_NACK ? F("A MIFARE PICC responded with NAK.") : F("Error in communication."); }
  void PICC_DumpDetailsToSerial(Uid *u) { Serial.print(F("Card UID:")); hex(u->uidByte, u->size); Serial.print(F("\\r\\nCard SAK: ")); if (u->sak < 16) Serial.print('0'); Serial.print(u->sak, HEX); Serial.print(F("\\r\\nPICC type: ")); Serial.println(PICC_GetTypeName(PICC_GetType(u->sak))); }
  void PICC_DumpToSerial(Uid *u) {
    PICC_DumpDetailsToSerial(u); Serial.println(F("Block  Data")); MIFARE_Key k; memset(k.keyByte, 0xFF, 6);
    for (uint8_t b = 0; b < 64; b++) {
      if (b % 4 == 0 && PCD_Authenticate(PICC_CMD_MF_AUTH_KEY_A, b, &k, u) != STATUS_OK) { Serial.println(F("PCD_Authenticate() failed")); break; }
      uint8_t all[18], room = 18; if (MIFARE_Read(b, all, &room) != STATUS_OK) break; if (b < 10) Serial.print(' '); Serial.print(b); Serial.print(F("    ")); hex(all, 16); Serial.println();
    }
    PICC_HaltA(); PCD_StopCrypto1();
  }
  static void hex(const uint8_t *p, uint8_t n) { while (n--) { Serial.print(*p < 16 ? F(" 0") : F(" ")); Serial.print(*p++, HEX); } }
};
`

const SIX = `#pragma once
#include <Arduino.h>
#include <Wire.h>
class BzSix {
protected:
  TwoWire *wire; uint8_t addr;
  bool put(uint8_t at, uint8_t v) { wire->beginTransmission(addr); wire->write(at); wire->write(v); return wire->endTransmission() == 0; }
  uint8_t look(uint8_t at) { ask(at, 1); return wire->read(); }
  void ask(uint8_t at, uint8_t n) { wire->beginTransmission(addr); wire->write(at); wire->endTransmission(false); wire->requestFrom(addr, n); }
  /** Change only some bits of a place */
  void part(uint8_t at, uint8_t mask, uint8_t v) { put(at, (look(at) & ~mask) | (v & mask)); }
  int16_t next() { uint8_t hi = wire->read(); return (uint16_t)hi << 8 | (uint8_t)wire->read(); }
  BzSix(uint8_t a = 0x68) : wire(&Wire), addr(a) {}
};
`
const TILT = `#pragma once
#include <bz_six.h>
#define MPU6050_ADDRESS_AD0_LOW 0x68
#define MPU6050_ADDRESS_AD0_HIGH 0x69
#define MPU6050_DEFAULT_ADDRESS 0x68
#define MPU6050_ACCEL_FS_2 0
#define MPU6050_ACCEL_FS_4 1
#define MPU6050_ACCEL_FS_8 2
#define MPU6050_ACCEL_FS_16 3
#define MPU6050_GYRO_FS_250 0
#define MPU6050_GYRO_FS_500 1
#define MPU6050_GYRO_FS_1000 2
#define MPU6050_GYRO_FS_2000 3
#define MPU6050_DLPF_BW_256 0
#define MPU6050_DLPF_BW_188 1
#define MPU6050_DLPF_BW_98 2
#define MPU6050_DLPF_BW_42 3
#define MPU6050_DLPF_BW_20 4
#define MPU6050_DLPF_BW_10 5
#define MPU6050_DLPF_BW_5 6
#define MPU6050_DHPF_RESET 0
#define MPU6050_DHPF_5 1
#define MPU6050_DHPF_2P5 2
#define MPU6050_DHPF_1P25 3
#define MPU6050_DHPF_0P63 4
#define MPU6050_DHPF_HOLD 7
#define MPU6050_INTMODE_ACTIVEHIGH 0
#define MPU6050_INTMODE_ACTIVELOW 1
#define MPU6050_INTDRV_PUSHPULL 0
#define MPU6050_INTDRV_OPENDRAIN 1
#define MPU6050_INTLATCH_50USPULSE 0
#define MPU6050_INTLATCH_WAITCLEAR 1
#define MPU6050_INTCLEAR_STATUSREAD 0
#define MPU6050_INTCLEAR_ANYREAD 1
#define MPU6050_INTERRUPT_MOT_BIT 6
#define MPU6050_INTERRUPT_DATA_RDY_BIT 0
class MPU6050 : BzSix {
public:
  MPU6050(uint8_t a = 0x68) : BzSix(a) {}
  void initialize() { put(0x6B, 1); setFullScaleGyroRange(0); setFullScaleAccelRange(0); }
  bool testConnection() { return (look(0x75) >> 1 & 0x3F) == 0x34; }
  void setSleepEnabled(bool on) { put(0x6B, on ? 0x41 : 1); }
  void setFullScaleAccelRange(uint8_t r) { part(0x1C, 0x18, r << 3); } void setFullScaleGyroRange(uint8_t r) { put(0x1B, r << 3); }
  void getMotion6(int16_t *ax, int16_t *ay, int16_t *az, int16_t *gx, int16_t *gy, int16_t *gz) { ask(0x3B, 14); *ax = next(); *ay = next(); *az = next(); next(); *gx = next(); *gy = next(); *gz = next(); }
  void getAcceleration(int16_t *x, int16_t *y, int16_t *z) { ask(0x3B, 6); *x = next(); *y = next(); *z = next(); } void getRotation(int16_t *x, int16_t *y, int16_t *z) { ask(0x43, 6); *x = next(); *y = next(); *z = next(); }
  void setRate(uint8_t r) { put(0x19, r); } uint8_t getRate() { return look(0x19); }
  void setDLPFMode(uint8_t m) { part(0x1A, 7, m); } uint8_t getDLPFMode() { return look(0x1A) & 7; }
  void setDHPFMode(uint8_t m) { part(0x1C, 7, m); } uint8_t getDHPFMode() { return look(0x1C) & 7; }
  void setMotionDetectionThreshold(uint8_t t) { put(0x1F, t); } uint8_t getMotionDetectionThreshold() { return look(0x1F); }
  void setMotionDetectionDuration(uint8_t t) { put(0x20, t); } uint8_t getMotionDetectionDuration() { return look(0x20); }
  void setInterruptMode(bool low) { part(0x37, 0x80, low << 7); } bool getInterruptMode() { return look(0x37) >> 7; }
  void setInterruptDrive(bool open) { part(0x37, 0x40, open << 6); } bool getInterruptDrive() { return look(0x37) >> 6 & 1; }
  void setInterruptLatch(bool on) { part(0x37, 0x20, on << 5); } bool getInterruptLatch() { return look(0x37) >> 5 & 1; }
  void setInterruptLatchClear(bool any) { part(0x37, 0x10, any << 4); } bool getInterruptLatchClear() { return look(0x37) >> 4 & 1; }
  void setIntEnabled(uint8_t v) { put(0x38, v); } uint8_t getIntEnabled() { return look(0x38); }
  void setIntMotionEnabled(bool on) { part(0x38, 0x40, on << 6); } bool getIntMotionEnabled() { return look(0x38) >> 6 & 1; }
  void setIntDataReadyEnabled(bool on) { part(0x38, 1, on); } bool getIntDataReadyEnabled() { return look(0x38) & 1; }
  /** Looking at the news also takes them away */
  uint8_t getIntStatus() { return look(0x3A); } bool getIntMotionStatus() { return look(0x3A) >> 6 & 1; } bool getIntDataReadyStatus() { return look(0x3A) & 1; }
  int16_t getTemperature() { ask(0x41, 2); return next(); }
  int16_t getAccelerationX() { ask(0x3B, 2); return next(); } int16_t getAccelerationY() { ask(0x3D, 2); return next(); } int16_t getAccelerationZ() { ask(0x3F, 2); return next(); }
  int16_t getRotationX() { ask(0x43, 2); return next(); } int16_t getRotationY() { ask(0x45, 2); return next(); } int16_t getRotationZ() { ask(0x47, 2); return next(); }
};
`
const TILT_ADA = `#pragma once
#include <bz_six.h>
#include <Adafruit_Sensor.h>
#define MPU6050_I2CADDR_DEFAULT 0x68
typedef enum { MPU6050_RANGE_2_G, MPU6050_RANGE_4_G, MPU6050_RANGE_8_G, MPU6050_RANGE_16_G } mpu6050_accel_range_t;
typedef enum { MPU6050_RANGE_250_DEG, MPU6050_RANGE_500_DEG, MPU6050_RANGE_1000_DEG, MPU6050_RANGE_2000_DEG } mpu6050_gyro_range_t;
typedef enum { MPU6050_BAND_260_HZ, MPU6050_BAND_184_HZ, MPU6050_BAND_94_HZ, MPU6050_BAND_44_HZ, MPU6050_BAND_21_HZ, MPU6050_BAND_10_HZ, MPU6050_BAND_5_HZ } mpu6050_bandwidth_t;
typedef enum { MPU6050_HIGHPASS_DISABLE, MPU6050_HIGHPASS_5_HZ, MPU6050_HIGHPASS_2_5_HZ, MPU6050_HIGHPASS_1_25_HZ, MPU6050_HIGHPASS_0_63_HZ, MPU6050_HIGHPASS_UNUSED, MPU6050_HIGHPASS_HOLD } mpu6050_highpass_t;
class Adafruit_MPU6050 : BzSix {
public:
  bool begin(uint8_t a = MPU6050_I2CADDR_DEFAULT, TwoWire *w = &Wire, int32_t = 0) {
    addr = a; wire = w; wire->begin(); if (look(0x75) != 0x68) return false;
    put(0x6B, 1); delay(1); setAccelerometerRange(MPU6050_RANGE_2_G); setGyroRange(MPU6050_RANGE_500_DEG); return true;
  }
  void setAccelerometerRange(mpu6050_accel_range_t r) { part(0x1C, 0x18, r << 3); } mpu6050_accel_range_t getAccelerometerRange() { return (mpu6050_accel_range_t)(look(0x1C) >> 3 & 3); }
  void setGyroRange(mpu6050_gyro_range_t r) { put(0x1B, r << 3); } mpu6050_gyro_range_t getGyroRange() { return (mpu6050_gyro_range_t)(look(0x1B) >> 3 & 3); }
  void setFilterBandwidth(mpu6050_bandwidth_t b) { put(0x1A, b); } mpu6050_bandwidth_t getFilterBandwidth() { return (mpu6050_bandwidth_t)(look(0x1A) & 7); }
  void setHighPassFilter(mpu6050_highpass_t f) { part(0x1C, 7, f); } mpu6050_highpass_t getHighPassFilter() { return (mpu6050_highpass_t)(look(0x1C) & 7); }
  void setSampleRateDivisor(uint8_t d) { put(0x19, d); } uint8_t getSampleRateDivisor() { return look(0x19); }
  void setInterruptPinPolarity(bool low) { part(0x37, 0x80, low << 7); } void setInterruptPinLatch(bool held) { part(0x37, 0x20, held << 5); }
  void setMotionInterrupt(bool on) { part(0x38, 0x40, on << 6); } bool getMotionInterruptStatus() { return look(0x3A) >> 6 & 1; }
  void setMotionDetectionThreshold(uint8_t t) { put(0x1F, t); } void setMotionDetectionDuration(uint8_t t) { put(0x20, t); }
  bool enableSleep(bool on) { return put(0x6B, on ? 0x41 : 1); }
  /** In metres per second squared, radians per second, and degrees */
  bool getEvent(sensors_event_t *a, sensors_event_t *g, sensors_event_t *t) {
    float ka = 9.80665f / (16384 >> getAccelerometerRange()), kg = 0.017453293f / (131.0f / (1 << getGyroRange())); uint32_t now = millis();
    memset(a, 0, sizeof *a); memset(g, 0, sizeof *g); memset(t, 0, sizeof *t); a->timestamp = g->timestamp = t->timestamp = now; a->type = SENSOR_TYPE_ACCELEROMETER; g->type = SENSOR_TYPE_GYROSCOPE; t->type = SENSOR_TYPE_AMBIENT_TEMPERATURE;
    ask(0x3B, 14); a->acceleration.x = next() * ka; a->acceleration.y = next() * ka; a->acceleration.z = next() * ka; t->temperature = next() / 340.0f + 36.53f; g->gyro.x = next() * kg; g->gyro.y = next() * kg; g->gyro.z = next() * kg; return true;
  }
};
`

/** Counts 4 for each click. Pins that can interrupt are never missed; the others are looked at in read(). */
const KNOB = `#pragma once
#include <Arduino.h>
class Encoder {
  uint8_t a, b, at; volatile int32_t n; Encoder *next;
  static Encoder *&all() { static Encoder *first = nullptr; return first; }
  static void woken() { for (Encoder *e = all(); e; e = e->next) e->look(); }
  uint8_t place() { return digitalRead(a) ? digitalRead(b) ? 0 : 1 : digitalRead(b) ? 3 : 2; }
  void look() { uint8_t now = place(), by = (now - at) & 3; if (by == 1) n++; else if (by == 3) n--; at = now; }
  void wake(uint8_t pin) { int i = digitalPinToInterrupt(pin); if (i != NOT_AN_INTERRUPT) attachInterrupt(i, woken, CHANGE); }
public:
  Encoder(uint8_t one, uint8_t two) : a(one), b(two), n(0) {
    pinMode(a, INPUT_PULLUP); pinMode(b, INPUT_PULLUP); delayMicroseconds(2000); at = place(); next = all(); all() = this;
    wake(a); wake(b);
  }
  int32_t read() { noInterrupts(); look(); int32_t v = n; interrupts(); return v; }
  int32_t readAndReset() { noInterrupts(); look(); int32_t v = n; n = 0; interrupts(); return v; }
  void write(int32_t v) { noInterrupts(); look(); n = v; interrupts(); }
};
`

/** The files that this code asks for */
export const gearHeaders = (code: string): Record<string, string> => ({
  ...(/RTClib\.h/.test(code) && { 'RTClib.h': CLOCK }), ...(/TM1637Display\.h/.test(code) && { 'TM1637Display.h': DIGITS }), ...(/MFRC522\.h/.test(code) && { 'MFRC522.h': CARDS }), ...(/\bEncoder\.h/.test(code) && { 'Encoder.h': KNOB }),
  ...(/MPU6050\.h/.test(code) && { 'bz_six.h': SIX, 'MPU6050.h': TILT, 'Adafruit_MPU6050.h': TILT_ADA }),
})
