unsigned long t;
void setup() {
  Serial.begin(9600);
  t = millis();
  for (int i = 0; i < 960; i++) Serial.write('x');
  Serial.flush();
  t = millis() - t;
  Serial.print('\n'); Serial.print(t);
}
void loop() {}
