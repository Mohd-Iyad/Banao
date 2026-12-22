volatile int n = 0;
void hit() { n++; digitalWrite(13, !digitalRead(13)); }
void setup() { Serial.begin(115200); pinMode(13, OUTPUT); pinMode(2, INPUT); attachInterrupt(digitalPinToInterrupt(2), hit, FALLING); }
void loop() { static int last = 0; if (n != last) { last = n; Serial.println(last); } }
