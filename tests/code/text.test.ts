import { describe, expect, it } from 'vitest'
import { blank, difference, findLines, overBrace, spareBrace } from '../../src/code/text'

const CODE = `// digitalWrite(LED, HIGH) turns it on
const int LED = 9;

void setup() {
  pinMode( LED , OUTPUT );
}

void loop() {
  digitalWrite(LED,   HIGH);
  delay(1000); // wait
  digitalWrite(LED, LOW);
}`

describe('finding code lines', () => {
  it('ignores spacing', () => {
    expect(findLines(CODE, 'pinMode(LED, OUTPUT)')).toEqual([5, 5])
    expect(findLines(CODE, 'void   loop(){')).toEqual([8, 8])
  })
  it('prefers code over comments, but finds comments too', () => {
    expect(findLines(CODE, 'digitalWrite(LED, HIGH)')).toEqual([9, 9])
    expect(findLines(CODE, 'turns it on')).toEqual([1, 1])
  })
  it('takes a range, and just the first line if the end is missing', () => {
    expect(findLines(CODE, 'digitalWrite', 'LOW')).toEqual([9, 11])
    expect(findLines(CODE, 'digitalWrite', 'nothing')).toEqual([9, 9])
  })
  it('gives null when it is not there', () => {
    expect(findLines(CODE, 'analogRead')).toBeNull()
    expect(findLines(CODE, '  ')).toBeNull()
  })
})

it('blanks comments and quotes without moving anything', () => {
  const s = 'a("x // y"); // int b\nint c; /* d\n */ e'
  expect(blank(s)).toBe('a("x // y");         \nint c;     \n    e')
  expect(blank(s, true).slice(0, 12)).toBe('a(        );')
  expect(blank(s)).toHaveLength(s.length)
})

describe('smallest change', () => {
  const apply = (a: string, b: string) => { const d = difference(a, b); return a.slice(0, d.from) + d.insert + a.slice(d.to) }
  it('turns one text into the other', () => {
    for (const [a, b] of [['abc', 'abXc'], ['aaa', 'aaaa'], ['aaaa', 'aa'], ['', 'x'], ['x', ''], ['one two', 'one 2 two'], ['same', 'same']]) expect(apply(a, b)).toBe(b)
  })
  it('touches only what changed', () => expect(difference('delay(1000);', 'delay(200);')).toMatchObject({ from: 6, to: 8, insert: '2' }))
})

describe('typing } above one that was added for you', () => {
  it('skips the empty line', () => {
    const text = 'if (a) {\n  b();\n  \n}\nc();', pos = text.indexOf('\n}'), gap = overBrace(text, pos)!
    expect(text.slice(0, gap.from) + text.slice(gap.to)).toBe('if (a) {\n  b();\n}\nc();')
    expect(gap.after).toBe('if (a) {\n  b();\n}'.length)
  })
  it('knows when a } waits for its {', () => {
    expect(spareBrace('void loop() {\n  if (a) \n    b();\n  }\n}')).toBe(true)
    expect(spareBrace('void loop() {\n  if (a) \n}')).toBe(false)
    expect(spareBrace('void loop() {\n  // }\n}')).toBe(false)
  })
  it('types a real one when it is needed, or when the line has text', () => {
    expect(overBrace('void f() {\n  if (a) {\n  \n}', 24)).toBeNull()
    expect(overBrace('{\n  b();\n}', 8)).toBeNull()
    expect(overBrace('{\n\nb();\n}', 2)).toBeNull()
  })
})
