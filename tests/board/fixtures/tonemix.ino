#include <Servo.h>
Servo s;
void setup() { s.attach(9); s.write(90); pinMode(5, OUTPUT); analogWrite(5, 128); tone(8, 440); }
void loop() {}
