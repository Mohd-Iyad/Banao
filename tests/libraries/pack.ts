// Makes a small .zip file, as GitHub does
import { deflateRawSync } from 'node:zlib'
/** `lie`: the size that the file says it has */
export function pack(files: Record<string, string>, lie?: number): Uint8Array {
  const parts: Buffer[] = [], list: Buffer[] = []; let at = 0
  Object.entries(files).forEach(([name, text], i) => {
    const n = Buffer.from(name), raw = Buffer.from(text), squeezed = i % 2 === 0, body = squeezed ? deflateRawSync(raw) : raw, head = Buffer.alloc(30), entry = Buffer.alloc(46), size = lie ?? raw.length
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(squeezed ? 8 : 0, 8); head.writeUInt32LE(body.length, 18); head.writeUInt32LE(size, 22); head.writeUInt16LE(n.length, 26)
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(squeezed ? 8 : 0, 10); entry.writeUInt32LE(body.length, 20); entry.writeUInt32LE(size, 24); entry.writeUInt16LE(n.length, 28); entry.writeUInt32LE(at, 42)
    parts.push(head, n, body); list.push(entry, n); at += 30 + n.length + body.length
  })
  const dir = Buffer.concat(list), end = Buffer.alloc(22), count = Object.keys(files).length; end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16)
  return new Uint8Array(Buffer.concat([...parts, dir, end]))
}
/** A small library in two languages, with a part in a folder of its own, and an example that must stay out */
export const BLINKY = {
  'Blinky-main/library.properties': 'name=Blinky Light\nversion=1.2.0\nincludes=Blinky.h\n', 'Blinky-main/LICENSE': 'MIT', 'Blinky-main/README.md': '# Blinky',
  'Blinky-main/src/Blinky.h': '#pragma once\r\n#include <Arduino.h>\r\n#include "deep/twice.h"\r\nclass Blinky {\r\n  int pin;\r\npublic:\r\n  Blinky(int p) : pin(p) {}\r\n  void begin();\r\n  int next(int n);\r\n};\r\n',
  'Blinky-main/src/Blinky.cpp': '#include "Blinky.h"\nvoid Blinky::begin() { pinMode(pin, OUTPUT); digitalWrite(pin, HIGH); }\nint Blinky::next(int n) { return twice(n) + 1; }\n',
  'Blinky-main/src/deep/twice.h': '#pragma once\n#ifdef __cplusplus\nextern "C" {\n#endif\nint twice(int n);\n#ifdef __cplusplus\n}\n#endif\n',
  // In C, not C++: malloc needs no cast there
  'Blinky-main/src/deep/twice.c': '#include "twice.h"\n#include <stdlib.h>\nint twice(int n) { int *p = malloc(sizeof(int)); *p = n * 2; int r = *p; free(p); return r; }\n',
  'Blinky-main/examples/Show/Show.ino': '#include <Blinky.h>\n', 'Blinky-main/examples/Show/other.h': 'int x;',
}
export const SKETCH = '#include <Blinky.h>\nBlinky light(13);\nvoid setup() {\n  Serial.begin(9600);\n  light.begin();\n  Serial.println(light.next(20));\n}\nvoid loop() {}\n'
