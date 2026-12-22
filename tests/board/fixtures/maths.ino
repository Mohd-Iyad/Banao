// Many different instructions: floats, long division, strings, sorting, memory on the heap
long seed = 12345;
int cmp(const void *a, const void *b) { return *(int *)a - *(int *)b; }
void setup() { Serial.begin(115200); }
void loop() {
  int v[40];
  for (int i = 0; i < 40; i++) { seed = seed * 1103515245L + 12345; v[i] = (seed >> 16) & 0x7fff; }
  qsort(v, 40, sizeof(int), cmp);
  float f = sqrt(v[7]) * sin(v[3] / 100.0) + pow(1.01, v[2] % 300);
  String s = String(f, 3) + "/" + String(v[39] / 7L) + "/" + String((int8_t)-v[5]) + "/" + String(abs((int8_t)v[9]));
  Serial.println(s);
  Serial.println(map(v[10], 0, 32767, -500, 500));
}
