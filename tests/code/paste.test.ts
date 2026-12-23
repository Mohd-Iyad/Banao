import { expect, test } from 'vitest'
import { withoutNumbers } from '../../src/code/text'
test('line numbers in front of copied code are left out', () => {
  expect(withoutNumbers('1 void setup() {\n2   pinMode(13, OUTPUT);\n3 }')).toBe('void setup() {\n  pinMode(13, OUTPUT);\n}')
  expect(withoutNumbers('9. int a;\r\n10.\r\n11. int b;\n')).toBe('int a;\n\nint b;\n')
  for (const same of ['void setup() {\n}\n', '1 int a;\n2 int b;', '1\n2\n3', '10, 20,\n11, 30,\n12, 40', 'int x = 1;\n2 + 3;\n4;', '1 a\n3 b\n4 c']) expect(withoutNumbers(same)).toBe(same)
})
