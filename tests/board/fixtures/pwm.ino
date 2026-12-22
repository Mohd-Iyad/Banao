// Six PWM pins; the value comes from serial as one byte
const int pins[] = {3, 5, 6, 9, 10, 11};
void setup() {
  Serial.begin(115200);
  for (int i = 0; i < 6; i++) { pinMode(pins[i], OUTPUT); analogWrite(pins[i], 64); }
}
void loop() {
  if (Serial.available()) {
    int v = Serial.read();
    for (int i = 0; i < 6; i++) analogWrite(pins[i], v);
  }
}
