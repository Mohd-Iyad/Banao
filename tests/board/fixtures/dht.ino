#include <DHT.h>
DHT dht(7, DHT11);
void setup() { Serial.begin(115200); dht.begin(); }
void loop() {
  delay(2000);
  float h = dht.readHumidity(), t = dht.readTemperature();
  Serial.print(t); Serial.print(' '); Serial.println(h);
}
