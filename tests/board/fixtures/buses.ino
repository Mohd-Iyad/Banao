#include <Wire.h>
#include <LiquidCrystal_I2C.h>
LiquidCrystal_I2C lcd(0x27, 16, 2);
byte spi(byte b) { SPDR = b; while (!(SPSR & _BV(SPIF))) {} return SPDR; }
void setup() {
  Serial.begin(115200);
  lcd.init(); lcd.print("hi");
  Wire.beginTransmission(0x27); Serial.println(Wire.endTransmission());
  Serial.println(Wire.requestFrom(0x68, 6));
  SPCR = _BV(SPE) | _BV(MSTR);
  Serial.println(spi(0x55));
}
void loop() {}
