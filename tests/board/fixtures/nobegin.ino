void setup() { pinMode(13, OUTPUT); }
void loop() { Serial.println("this sketch forgot Serial.begin, so nothing can arrive on the computer"); digitalWrite(13, !digitalRead(13)); }
