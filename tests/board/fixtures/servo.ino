#include <Servo.h>
Servo s;
void setup() { s.attach(9); s.write(0); delay(200); s.write(90); delay(200); s.write(180); delay(200); s.detach(); }
void loop() {}
