#include <avr/eeprom.h>
void setup() {
  Serial.begin(115200);
  uint8_t runs = eeprom_read_byte((uint8_t *)5);
  runs++;
  eeprom_write_byte((uint8_t *)5, runs);
  Serial.println(runs);
}
void loop() {}
