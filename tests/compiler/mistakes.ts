// Typical student mistakes. Each one changes lines of a good sketch; `record.ts` stores what gcc really says about it.
export const GOOD = `const int LED = 9;
int count = 0;
void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
}
void loop() {
  int value = analogRead(A0);
  if (value > 500) {
    digitalWrite(LED, HIGH);
  } else {
    digitalWrite(LED, LOW);
  }
  for (int i = 0; i < 3; i++) {
    count = count + i;
  }
  Serial.println(value);
  delay(100);
}`
export interface Mistake {
  id: string; code: string
  /** Where the message must point */
  line: number
  title: RegExp; help?: RegExp
  /** The repaired line, when a repair is certain. 'none' = there must be no repair. */
  fix?: string
}
/** Replace lines of the good sketch. `null` removes the line. */
const change = (lines: Record<number, string | null>) => GOOD.split('\n').flatMap((t, i) => i + 1 in lines ? lines[i + 1] ?? [] : t).join('\n')
const m = (id: string, code: Record<number, string | null> | string, line: number, title: RegExp, help?: RegExp, fix?: string): Mistake =>
  ({ id, code: typeof code === 'string' ? code : change(code), line, title, help, fix })
const semi = /missing a semicolon at the end/, word = (w: string) => new RegExp(`does not know the word ${w}\\.`), mean = (w: string) => new RegExp(`Did you mean ${w}\\?`)

export const MISTAKES: Mistake[] = [
  m('semicolon', { 4: '  pinMode(LED, OUTPUT)' }, 4, semi, undefined, '  pinMode(LED, OUTPUT);'),
  m('semicolon-last', { 18: '  delay(100)' }, 18, semi, undefined, '  delay(100);'),
  m('semicolon-global', { 1: 'const int LED = 9' }, 1, semi, undefined, 'const int LED = 9;'),
  m('semicolon-comment', { 17: '  Serial.println(value)   // show it' }, 17, semi, undefined, '  Serial.println(value);   // show it'),
  m('semicolon-blank-lines', { 17: '  Serial.println(value)\n\n  // wait a bit\n' }, 17, semi, undefined, '  Serial.println(value);'),
  m('semicolon-declaration', { 8: '  int value = analogRead(A0)' }, 8, semi, undefined, '  int value = analogRead(A0);'),
  m('semicolon-before-else', { 10: '    digitalWrite(LED, HIGH)' }, 10, semi, undefined, '    digitalWrite(LED, HIGH);'),
  m('paren-end', { 17: '  Serial.println(value;' }, 17, /missing a closing \)/, undefined, '  Serial.println(value);'),
  m('paren-if', { 9: '  if (value > 500 {' }, 9, /missing a closing \)/, undefined, '  if (value > 500) {'),
  m('paren-extra', { 17: '  Serial.println(value));' }, 17, /has an extra \)/),
  m('paren-open', { 17: '  Serial.println value);' }, 17, /missing an opening \(|has an extra \)/),
  m('brace-end', { 19: null }, 7, /The \{ on line 7 has no closing \}/),
  m('brace-if', { 11: '  else {' }, 9, /The \{ on line 9 has no closing \}/),
  m('brace-setup', { 6: null }, 3, /The \{ on line 3 has no closing \}/),
  m('brace-for', { 16: null }, 14, /The \{ on line 14 has no closing \}/),
  m('brace-extra', { 19: '}\n}' }, 20, /has an extra \}/),
  m('brace-extra-middle', { 13: '  }\n  }' }, 14, /has an extra \}/),
  m('brace-open', { 3: 'void setup()' }, 3, /needs a \{ at the end/, undefined, 'void setup() {'),
  m('quote-end', { 17: '  Serial.println("hello);' }, 17, /no closing "/, undefined, '  Serial.println("hello");'),
  m('quote-missing', { 17: '  Serial.println(Hello);' }, 17, word('Hello'), /"quotes"/),
  m('quote-single', { 17: "  Serial.println('hello world');" }, 17, /single quote/, /double quotes|"/, '  Serial.println("hello world");'),
  m('curly-quotes', { 17: '  Serial.println(“hello”);' }, 17, /curly quote/, undefined, '  Serial.println("hello");'),
  m('case-digitalwrite', { 10: '    digitalwrite(LED, HIGH);' }, 10, word('digitalwrite'), mean('digitalWrite'), '    digitalWrite(LED, HIGH);'),
  m('case-pinmode', { 4: '  PinMode(LED, OUTPUT);' }, 4, word('PinMode'), mean('pinMode'), '  pinMode(LED, OUTPUT);'),
  m('case-high', { 10: '    digitalWrite(LED, high);' }, 10, word('high'), mean('HIGH'), '    digitalWrite(LED, HIGH);'),
  m('case-output', { 4: '  pinMode(LED, Output);' }, 4, word('Output'), mean('OUTPUT'), '  pinMode(LED, OUTPUT);'),
  m('case-serial', { 5: '  serial.begin(9600);' }, 5, word('serial'), mean('Serial'), '  Serial.begin(9600);'),
  m('case-println', { 17: '  Serial.printIn(value);' }, 17, /Serial does not have printIn/, mean('println'), '  Serial.println(value);'),
  m('case-own-name', { 10: '    digitalWrite(led, HIGH);' }, 10, word('led'), mean('LED'), '    digitalWrite(LED, HIGH);'),
  m('case-delay', { 18: '  Delay(100);' }, 18, word('Delay'), mean('delay'), '  delay(100);'),
  m('case-type', { 2: 'Int count = 0;' }, 2, word('Int'), mean('int'), 'int count = 0;'),
  m('case-type-inside', { 8: '  Int value = analogRead(A0);' }, 8, word('Int'), mean('int'), '  int value = analogRead(A0);'),
  m('case-const', { 1: 'Const int LED = 9;' }, 1, word('Const'), mean('const'), 'const int LED = 9;'),
  m('case-if', { 9: '  If (value > 500) {' }, 9, word('If'), mean('if'), '  if (value > 500) {'),
  m('case-for', { 14: '  For (int i = 0; i < 3; i++) {' }, 14, word('For'), mean('for'), '  for (int i = 0; i < 3; i++) {'),
  m('case-else', { 11: '  } Else {' }, 11, word('Else'), mean('else'), '  } else {'),
  m('case-setup', { 3: 'void Setup() {' }, 3, /needs a part called setup/, /line 3\? It is written Setup/, 'void setup() {'),
  m('case-loop', { 7: 'void Loop() {' }, 7, /needs a part called loop/, /It is written Loop/, 'void loop() {'),
  m('case-void', { 3: 'Void setup() {' }, 3, word('Void'), mean('void'), 'void setup() {'),
  m('spelling-name', { 17: '  Serial.println(valeu);' }, 17, word('valeu'), mean('value')),
  m('spelling-function', { 8: '  int value = anologRead(A0);' }, 8, word('anologRead'), mean('analogRead')),
  m('undeclared', { 17: '  Serial.println(speed);' }, 17, word('speed'), /make it first|spelling/),
  m('undeclared-function', { 18: '  blink();' }, 18, word('blink'), /spelling/),
  m('no-setup', 'void loop() {\n  delay(1);\n}', 1, /needs a part called setup/, /Add void setup\(\)/),
  m('no-loop', 'void setup() {\n  pinMode(13, OUTPUT);\n}', 1, /needs a part called loop/, /Add void loop\(\)/),
  m('empty', '', 1, /needs a part called setup/),
  m('two-setups', { 6: '}\nvoid setup() {\n}' }, 7, /second part called setup/, /line 3/),
  m('two-names', { 9: '  int value = 3;\n  if (value > 500) {' }, 9, /value .*twice|second .*value/, /line 8/),
  m('two-names-other-type', { 2: 'int count = 0;\nfloat count = 1;' }, 3, /count .*twice|second .*count/, /line 2/),
  m('few-arguments', { 10: '    digitalWrite(LED);' }, 10, /digitalWrite needs a pin and HIGH or LOW/, /missing/),
  m('many-arguments', { 18: '  delay(100, 5);' }, 18, /delay needs a number/, /too much/),
  m('no-arguments', { 8: '  int value = analogRead();' }, 8, /analogRead needs a pin/, /missing/),
  m('own-arguments', 'void blink(int times) {\n  delay(times);\n}\nvoid setup() {\n}\nvoid loop() {\n  blink();\n}', 7, /blink needs 1 thing/, /line 1/),
  m('comma', { 10: '    digitalWrite(LED HIGH);' }, 10, /needs a comma/),
  m('no-brackets', { 8: '  int value = analogRead;' }, 8, /analogRead needs \( \) after it/),
  m('no-brackets-statement', { 17: '  Serial.println;' }, 17, /println needs \( \) after it/),
  m('if-assign', { 9: '  if (value = 500) {' }, 9, /one = /, /==/, '  if (value == 500) {'),
  m('if-assign-not', { 9: '  if (value =! 500) {' }, 9, /=!/, /!=/, '  if (value != 500) {'),
  m('if-assign-read', { 9: '  if (digitalRead(7) = HIGH) {' }, 9, /one = /, /==/, '  if (digitalRead(7) == HIGH) {'),
  m('if-order', { 9: '  if (value => 500) {' }, 9, /=>/, />=/, '  if (value >= 500) {'),
  m('if-semicolon', { 9: '  if (value > 500); {' }, 9, /take away the ;/, undefined, '  if (value > 500) {'),
  m('for-semicolon', { 14: '  for (int i = 0; i < 3; i++); {' }, 14, /take away the ;/, undefined, '  for (int i = 0; i < 3; i++) {'),
  m('if-no-brackets', { 9: '  if value > 500 {' }, 9, /if needs .*\( \)/, undefined, '  if (value > 500) {'),
  m('else-condition', { 11: '  } else (value > 100) {' }, 11, /else .*question|else cannot/, /else if/),
  m('else-alone', { 9: '  {' }, 11, /else needs an if just before it/),
  m('for-commas', { 14: '  for (int i = 0, i < 3, i++) {' }, 14, /for needs ; between/, /for \(int i = 0; i < 3; i\+\+\)/, '  for (int i = 0; i < 3; i++) {'),
  m('compare-statement', { 15: '    count == count + i;' }, 15, /==/, /one =/, '    count = count + i;'),
  m('colon', { 17: '  Serial.println(value):' }, 17, /has a : where a ; should be/, undefined, '  Serial.println(value);'),
  m('comma-end', { 17: '  Serial.println(value),' }, 17, /has a , where a ; should be/, undefined, '  Serial.println(value);'),
  m('outside', { 6: '}\ndigitalWrite(LED, HIGH);' }, 7, /is outside setup and loop/),
  m('outside-assign', { 2: 'int count;\ncount = 5;' }, 3, /is outside setup and loop/),
  m('outside-if', { 2: 'int count = 0;\nif (count > 1) {\n}' }, 3, /is outside setup and loop/),
  m('servo-include', 'Servo arm;\nvoid setup() {\n  arm.attach(9);\n}\nvoid loop() {\n  arm.write(90);\n}', 1, /needs the Servo library/, /#include <Servo\.h>/, '#include <Servo.h>\nServo arm;'),
  m('dht-include', '// my sensor\nDHT dht(2, DHT11);\nvoid setup() {\n  dht.begin();\n}\nvoid loop() {\n}', 2, /needs the DHT library/, /#include <DHT\.h>/, '#include <DHT.h>\n// my sensor'),
  m('include-case', '#include <servo.h>\nServo arm;\nvoid setup() {\n}\nvoid loop() {\n}', 1, /library .*servo/, mean('Servo\\.h'), '#include <Servo.h>'),
  m('include-unknown', '#include <Robot9.h>\nvoid setup() {\n}\nvoid loop() {\n}', 1, /library .*Robot9/),
  m('include-not-here', '#include <Adafruit_TCS34725.h>\nAdafruit_TCS34725 bus;\nvoid setup() {\n}\nvoid loop() {\n}', 1, /Banao does not have .*Adafruit.TCS34725/),
  m('include-semicolon', '#include <Servo.h>;\nServo arm;\nvoid setup() {\n  arm.attech(9);\n}\nvoid loop() {\n}', 4, /arm does not have attech/, mean('attach')),
  m('include-brackets', '#include Servo.h\nServo arm;\nvoid setup() {\n}\nvoid loop() {\n}', 1, /needs < and >/, undefined, '#include <Servo.h>'),
  m('define-semicolon', '#define LED 9;\nvoid setup() {\n  pinMode(LED, OUTPUT);\n}\nvoid loop() {\n}', 1, /take away the ;/, undefined, '#define LED 9'),
  m('define-equals', '#define LED = 9\nvoid setup() {\n  pinMode(LED, OUTPUT);\n}\nvoid loop() {\n}', 1, /take away the =/, undefined, '#define LED 9'),
  m('const-change', { 15: '    LED = 5;' }, 15, /LED is const, so it cannot change/),
  m('space-in-name', { 2: 'int my count = 0;' }, 2, /space in a name/),
  m('number-name', { 2: 'int 2count = 0;' }, 2, /name .*number/),
  m('keyword-name', { 2: 'int new = 0;\nint count = 0;' }, 2, /new .*name/),
  m('function-in-function', 'void setup() {\n  void blink() {\n    delay(5);\n  }\n}\nvoid loop() {\n}', 2, /inside another|blink .*inside/),
  m('no-type', { 2: 'count = 0;' }, 2, /needs a word like int|outside setup and loop/),
  m('slash-comment', { 17: '  / show the value' }, 17, /only one \//, /\/\//, '  // show the value'),
  m('stray', { 17: '  Serial.println(value);;@' }, 17, /has a @ that does not belong/),
  m('hash-word', { 17: '  #Serial.println(value);' }, 17, /#/),
  m('comment-open', { 8: '  /* read the knob\n  int value = analogRead(A0);' }, 8, /no closing \*\//),
  m('return-value', { 1: 'const int LED = 9;\nint x = setup();' }, 2, /setup .*(gives|answer)/),
  m('too-big', 'const char words[] PROGMEM = "x";\nconst byte big[32000] PROGMEM = {1};\nvoid setup() {\n  Serial.begin(9600);\n  Serial.println(pgm_read_byte(&big[millis()]));\n}\nvoid loop() {\n}', 2, /too big for the board/),
  m('too-much-memory', 'int big[2000];\nvoid setup() {\n  big[millis()] = 1;\n  Serial.println(big[millis()]);\n}\nvoid loop() {\n}', 1, /too much memory/),
  m('string-number', { 8: '  int value = "hello";' }, 8, /words into a box for numbers|words .*number/),
  m('missing-operator', { 15: '    count = count i;' }, 15, /not finished|something is missing/),
  m('unfinished', { 15: '    count = count + ;' }, 15, /is not finished/),
  m('case-serial-print', { 17: '  Serial.Println(value);' }, 17, /Serial does not have Println/, mean('println'), '  Serial.println(value);'),
  m('dot-missing', { 5: '  Serialbegin(9600);' }, 5, word('Serialbegin'), /Serial\.begin/, '  Serial.begin(9600);'),
  m('comma-dot', { 5: '  Serial,begin(9600);' }, 5, /has a , where a \. should be/, /Serial\.begin/, '  Serial.begin(9600);'),
  m('include-no-hash', 'include <Servo.h>\nServo arm;\nvoid setup() {\n}\nvoid loop() {\n}', 1, /needs a # in front of include/, undefined, '#include <Servo.h>'),
  m('include-open', '#include <Servo.h\nServo arm;\nvoid setup() {\n}\nvoid loop() {\n}', 1, /needs < and >/, undefined, '#include <Servo.h>'),
  m('hidden-space', { 17: '  Serial.println(\u00a0value);' }, 17, /hidden character/, undefined, '  Serial.println( value);'),
  m('long-dash', { 15: '    count = count \u2013 i;' }, 15, /long dash/, undefined, '    count = count - i;'),
  m('missing-equals', { 2: 'int count 0;' }, 2, /needs an = between count and 0/, undefined, 'int count = 0;'),
  m('other-block', { 3: 'void setup() {\n  int speed = 5;', 18: '  delay(speed);' }, 19, /speed cannot be used here/, /line 4/),
  m('made-later', 'void setup() {\n  delay(speed);\n}\nvoid loop() {\n}\nint speed = 5;', 2, /uses speed before it is made/, /line 6/),
  m('two-lines-in-one', { 18: '  delay(100) delay(5);' }, 18, /missing a ; between/, undefined, '  delay(100); delay(5);'),
  m('one-line-block', 'void setup() { pinMode(9, OUTPUT) }\nvoid loop() {\n}', 1, /missing a semicolon before the \}/, undefined, 'void setup() { pinMode(9, OUTPUT); }'),
  m('python-if', { 9: '  if (value > 500):' }, 9, /a : where a \{ should be/, undefined, '  if (value > 500) {'),
  m('brace-if-open', { 9: '  if (value > 500)' }, 9, /needs a \{ at the end/, undefined, '  if (value > 500) {'),
  m('setup-semicolon', { 3: 'void setup(); {' }, 3, /take away the ;/, undefined, 'void setup() {'),
  m('else-semicolon', { 11: '  } else; {' }, 11, /take away the ; after else/, undefined, '  } else {'),
  m('and-missing', { 9: '  if (value > 500 count < 3) {' }, 9, /is not finished/, /&&/),
  m('words-in-delay', { 18: '  delay("100");' }, 18, /delay cannot use words/),
  m('for-assign', { 14: '  for (int i = 0; i = 3; i++) {' }, 14, /one = in the middle/),
  m('attach-empty', '#include <Servo.h>\nServo arm;\nvoid setup() {\n  arm.attach();\n}\nvoid loop() {\n}', 4, /attach needs a pin/),
  m('servo-case', '#include <Servo.h>\nservo arm;\nvoid setup() {\n  arm.attach(9);\n}\nvoid loop() {\n}', 2, word('servo'), mean('Servo'), 'Servo arm;'),
  m('call-own-no-brackets', 'void blink() {\n  delay(5);\n}\nvoid setup() {\n}\nvoid loop() {\n  blink;\n}', 7, /blink needs \( \) after it/, undefined, '  blink();'),
  m('multiply', { 15: '    count = 2(i + 1);' }, 15, /number right before a \(/, /multiply/),
  m('comma-end-args', { 10: '    digitalWrite(LED, );' }, 10, /is not finished/),
  m('dot-on-number', { 17: '  value.print();' }, 17, /cannot go after value/),
  m('text-line', { 17: '  show the value please' }, 17, word('show')),
  m('return-word', { 17: '  retrun;' }, 17, word('retrun'), mean('return')),
  m('two-mistakes-own-part', 'void blink(int times);\nvoid setup() {\n  blink(3);\n}\nvoid loop() {\n}', 3, /uses blink, but blink is never made/),
  m('for-brace', { 14: '  for (int i = 0; i < 3; i++)' }, 14, /needs a \{ at the end/, undefined, '  for (int i = 0; i < 3; i++) {'),
  m('no-object', { 5: '  .begin(9600);' }, 5, /is not finished/, /before \./),
  m('no-member', { 5: '  Serial.(9600);' }, 5, /needs a word after the dot/, /Serial\.begin/),
  m('no-part-name', { 3: 'void () {' }, 3, /needs a name before the \(/),
  m('no-name', { 2: 'int = 0;' }, 2, /needs a name after int/),
  m('no-instruction', { 4: '  (LED, OUTPUT);' }, 4, /needs an instruction before the \(/),
  m('no-if', { 9: '  (value > 500) {', 11: '  }', 12: null, 13: null }, 9, /needs a word before the \(/),
  m('list-comma', { 2: 'int count = 0;\nint notes[] = {262 330, 392};' }, 3, /needs a comma between the things in its list/),
  m('list-semicolon', { 2: 'int count = 0;\nint notes[] = {262, 330, 392}' }, 3, semi, undefined, 'int notes[] = {262, 330, 392};'),
  m('list-bracket', { 2: 'int count = 0;\nint notes[] = {1, 2};', 17: '  tone(8, notes[1, 200);' }, 18, /missing a closing \]/),
  m('no-answer-used', { 15: '    count + i;' }, 15, /does nothing with its answer/),
  m('while-true-case', { 9: '  if (value == True) {' }, 9, word('True'), mean('true'), '  if (value == true) {'),
]
