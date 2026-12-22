void setup() { Serial.begin(9600); Serial.setTimeout(50); Serial.println("ready"); }
void loop() {
  if (Serial.available()) {
    long a = Serial.parseInt();
    long b = Serial.parseInt();
    while (Serial.available()) Serial.read();
    Serial.println(a + b);
  }
}
