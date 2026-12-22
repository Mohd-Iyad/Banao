void setup() { Serial.begin(115200); }
void loop() {
  int v[7];
  for (int i = 0; i < 6; i++) v[i] = analogRead(A0 + i);
  analogReference(INTERNAL);
  v[6] = analogRead(A0);
  analogReference(DEFAULT);
  for (int i = 0; i < 7; i++) { Serial.print(v[i]); Serial.print(i < 6 ? ' ' : '\n'); }
}
