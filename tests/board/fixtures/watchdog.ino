#include <avr/wdt.h>
void setup() { Serial.begin(115200); Serial.println("start"); pinMode(13, OUTPUT); digitalWrite(13, HIGH); wdt_enable(WDTO_250MS); }
void loop() {}
