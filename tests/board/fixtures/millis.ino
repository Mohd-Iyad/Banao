unsigned long next = 0;
void setup() { Serial.begin(115200); }
void loop() {
  if (millis() >= next) {
    next += 1000;
    Serial.print(millis()); Serial.print(' '); Serial.println(micros());
  }
}
