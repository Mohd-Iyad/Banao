// Runs a small part of the Arduino language so the mockup's code box really works.
// Mockup only: the real Banao compiles the code and runs it on a simulated chip.
window.Sketch = (() => {
  const FN = { // name: [fewest things, most things, what to put in the brackets]
    pinMode: [2, 2, 'a pin and a mode'], digitalWrite: [2, 2, 'a pin and HIGH or LOW'], digitalRead: [1, 1, 'a pin'],
    analogWrite: [2, 2, 'a pin and a number'], analogRead: [1, 1, 'a pin'], delay: [1, 1, 'a number'], millis: [0, 0, 'nothing'],
    map: [5, 5, 'five numbers'], constrain: [3, 3, 'three numbers'], min: [2, 2, 'two numbers'], max: [2, 2, 'two numbers'],
    abs: [1, 1, 'a number'], random: [1, 2, 'one or two numbers'],
    'Serial.begin': [1, 1, 'a speed'], 'Serial.print': [1, 2, 'something to show'], 'Serial.println': [0, 2, 'something to show'] }
  const K = { HIGH: 1, LOW: 0, true: 1, false: 0, OUTPUT: 1, INPUT: 0, INPUT_PULLUP: 2, LED_BUILTIN: 13, A0: 14, A1: 15, A2: 16, A3: 17, A4: 18, A5: 19 }
  const TYPES = ['int', 'long', 'float', 'double', 'bool', 'boolean', 'byte', 'char', 'void', 'unsigned', 'String', 'const']
  const WORDS = ['if', 'else', 'while', 'for', 'return', 'break']
  const fail = (line, msg, why, raw, fix) => { throw { sketch: true, line, msg, why, raw, fix } }
  const far = (a, b) => { const d = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] != b[j - 1])); p = t } } return d[b.length] }
  const like = (w, list) => { const l = w.toLowerCase(), r = list.map(x => [far(l, x.toLowerCase()), x]).sort((a, b) => a[0] - b[0])[0]; return r && r[0] <= Math.min(2, Math.floor(w.length / 3)) ? r[1] : null }

  function tokens(src) {
    const t = []; let i = 0, line = 1
    while (i < src.length) {
      const c = src[i], r = src.slice(i); let m
      if (c == '\n') { line++; i++ } else if (/\s/.test(c)) i++
      else if (m = r.match(/^\/\/.*/)) i += m[0].length
      else if (r.startsWith('/*')) { const e = r.indexOf('*/'), s = e < 0 ? r : r.slice(0, e + 2); line += s.split('\n').length - 1; i += s.length }
      else if (c == '#') fail(line, `Line ${line} starts with #.`, 'This mockup cannot use # lines yet. Please remove it.', 'mockup limit')
      else if (/[“”‘’]/.test(c)) fail(line, `Line ${line} has curly quote marks.`, 'Code needs straight ones: "', "error: stray '\\342' in program")
      else if (c == '"') { m = r.match(/^"([^"\n]*)"/); if (!m) fail(line, `Line ${line} has words with no closing "`, 'Put a " at the start and at the end of the words.', 'error: missing terminating " character'); t.push({ k: 's', v: m[1], line }); i += m[0].length }
      else if (m = r.match(/^(\d+\.\d*|\.\d+|\d+)/)) { t.push({ k: 'n', v: m[0], line }); i += m[0].length }
      else if (m = r.match(/^[A-Za-z_]\w*(\.\w+)?/)) { t.push({ k: 'w', v: m[0], line }); i += m[0].length }
      else if (m = r.match(/^(\+\+|--|[-+*\/%]=|[=!<>]=|&&|\|\||[-+*\/%=<>!(){};,?:])/)) { t.push({ k: 'p', v: m[0], line }); i += m[0].length }
      else fail(line, `Line ${line} has a ${c} that does not belong there.`, 'Check that line for an extra character.', `error: stray '${c}' in program`)
    }
    t.push({ k: 'end', v: '', line }); return t
  }

  function parse(src) {
    const T = tokens(src), funcs = {}, known = {}; let p = 0, scopes = [{}]
    T.forEach((x, i) => { if (TYPES.includes(x.v) && T[i + 1].k == 'w' && T[i + 2]?.v == '(') known[T[i + 1].v] = 1 })
    const at = v => T[p].k != 's' && T[p].v == v, take = v => at(v) && ++p, prev = () => T[p - 1] || T[0]
    const isType = () => T[p].k == 'w' && TYPES.includes(T[p].v)
    const semi = () => { if (take(';')) return; const l = prev().line
      if (at(')')) fail(l, `Line ${l} has an extra )`, 'Every ( needs one ) and no more.', "error: expected ';' before ')' token")
      fail(l, `Line ${l} is missing a semicolon at the end.`, 'Every instruction ends with ; so the board knows where it stops.', `error: expected ';' before '${T[p].v || 'end'}'`, 'semi') }
    const close = l => { if (take(')')) return; if (T[p].line == l && 'nws'.includes(T[p].k)) fail(l, `Line ${l} needs a comma between the things in the brackets.`, 'For example: analogWrite(LED, 100);', `error: expected ')' before '${T[p].v}'`)
      fail(l, `Line ${l} is missing a closing )`, 'Every ( needs a ) after it.', `error: expected ')' before '${T[p].v || 'end'}'`) }
    const find = w => scopes.some(s => w in s)
    const unknown = (w, line, call) => { const all = [...Object.keys(FN), ...Object.keys(K), ...Object.keys(known), ...TYPES, ...WORDS, ...scopes.flatMap(s => Object.keys(s))], g = like(w, all)
      fail(line, `Line ${line}: the board does not know the word ${w}.`, g ? `Did you mean ${g}? Capital letters matter.` : call ? 'Check the spelling.' : `Check the spelling. If it is words to show, put them in "quotes".`, `error: '${w}' was not declared in this scope`) }
    function prim() {
      const t = T[p]
      if (t.k == 'n') { p++; return { op: 'n', v: +t.v, t: t.v.includes('.') ? 'f' : +t.v > 32767 ? 'l' : 'i' } }
      if (t.k == 's') { p++; return { op: 'n', v: t.v, t: 's' } }
      if (take('(')) { const e = expr(); close(t.line); return e }
      for (const o of ['-', '!', '+']) if (take(o)) return { op: 'u' + o, a: prim() }
      for (const o of ['++', '--']) if (take(o)) { const a = prim(); return { op: 'set', name: a.name, e: { op: o[0], a, b: { op: 'n', v: 1, t: 'i' } } } }
      if (t.k == 'w' && !TYPES.includes(t.v) && !WORDS.includes(t.v)) {
        p++
        if (take('(')) {
          if (!FN[t.v] && !known[t.v]) unknown(t.v, t.line, 1)
          const args = []; if (!at(')')) do args.push(expr()); while (take(','))
          close(t.line); const f = FN[t.v]
          if (f && (args.length < f[0] || args.length > f[1])) fail(t.line, `Line ${t.line}: ${t.v} needs ${f[2]} in its brackets.`, args.length < f[0] ? 'Something is missing.' : 'There is too much in there.', `error: wrong number of arguments to '${t.v}'`)
          return { op: 'call', name: t.v, args, line: t.line }
        }
        if (FN[t.v] || known[t.v]) fail(t.line, `Line ${t.line}: ${t.v} needs ( ) after it.`, `Put ${FN[t.v]?.[2] || 'the brackets'} in there.`, 'error: statement has no effect')
        if (find(t.v)) { for (const o of ['++', '--']) if (take(o)) return { op: 'set', name: t.v, old: 1, line: t.line, e: { op: o[0], a: { op: 'v', name: t.v }, b: { op: 'n', v: 1, t: 'i' } } }
          return { op: 'v', name: t.v, line: t.line } }
        if (t.v in K) return { op: 'n', v: K[t.v], t: 'i' }
        unknown(t.v, t.line)
      }
      const l = prev().line
      fail(l, `Line ${l} is not finished.`, t.v ? `Something is missing before ${t.v}` : 'The code stops too early.', `error: expected primary-expression before '${t.v}'`)
    }
    const LV = [['||'], ['&&'], ['==', '!='], ['<', '>', '<=', '>='], ['+', '-'], ['*', '/', '%']]
    const bin = n => { if (n == LV.length) return prim(); let a = bin(n + 1), o; while (T[p].k == 'p' && (o = LV[n].find(x => at(x)))) { p++; a = { op: o, a, b: bin(n + 1), line: prev().line } } return a }
    function expr() {
      const a = bin(0), l = prev().line
      for (const o of ['=', '+=', '-=', '*=', '/=', '%=']) if (at(o)) { p++
        if (a.op != 'v') fail(l, `Line ${l}: only a named box can go before =`, 'To compare two things, use ==', 'error: lvalue required as left operand of assignment')
        if (scopes.some(s => s[a.name] == 'const')) fail(l, `Line ${l}: ${a.name} is const, so it cannot change.`, 'const means it always stays the same.', `error: assignment of read-only variable '${a.name}'`)
        const e = expr(); return { op: 'set', name: a.name, line: l, e: o == '=' ? e : { op: o[0], a, b: e } } }
      if (take('?')) { const b = expr(); if (!take(':')) fail(l, `Line ${l} is missing a :`, 'A ? needs a : after it.', "error: expected ':'"); return { op: '?', a, b, c: expr() } }
      return a
    }
    function type() { let c = false, t = ''; while (isType()) { if (T[p].v == 'const') c = true; else t += (t && ' ') + T[p].v; p++ } return { c, t: t || 'int' } }
    const kind = t => /String/.test(t) ? 's' : /float|double/.test(t) ? 'f' : /byte|unsigned char/.test(t) ? 'b' : /bool/.test(t) ? 'o' : /unsigned long/.test(t) ? 'ul' : /long/.test(t) ? 'l' : /unsigned/.test(t) ? 'ui' : 'i'
    function decl() {
      const line = T[p].line, ty = type(), vars = []
      do { const n = T[p]; if (n.k != 'w') fail(line, `Line ${line} needs a name after ${ty.t}.`, 'For example: int value = 5;', 'error: expected unqualified-id')
        p++; const e = take('=') ? expr() : null; scopes.at(-1)[n.v] = ty.c ? 'const' : 'var'; vars.push({ name: n.v, t: kind(ty.t), e }) } while (take(','))
      semi(); return { op: 'decl', vars, line }
    }
    function block() {
      const o = T[p - 1], b = []; scopes.push({})
      while (!at('}')) { if (T[p].k == 'end' || (isType() && T[p + 1].k == 'w' && T[p + 2].v == '(')) fail(o.line, `The { on line ${o.line} has no closing }`, 'Every { needs a } after it.', "error: expected '}' at end of input"); b.push(stmt()) }
      p++; scopes.pop(); return { op: 'block', b, end: prev().line }
    }
    const ask = (w, l) => { if (!take('(')) fail(l, `Line ${l}: ${w} needs its question in ( )`, 'For example: if (value > 100)', `error: expected '(' before '${T[p].v}'`); const e = expr(); close(l); return e }
    function stmt() {
      const t = T[p], line = t.line
      if (take('{')) return block()
      if (take(';')) return { op: 'block', b: [] }
      if (take('if')) { const c = ask('if', line)
        if (at(';')) fail(line, `Line ${line}: take away the ; after the )`, 'The if needs to join on to the { } after it.', "warning: suggest braces around empty body in an 'if' statement")
        const a = stmt(), b = take('else') ? stmt() : null; return { op: 'if', c, a, b, line } }
      if (at('else')) fail(line, `Line ${line}: else needs an if just before it.`, 'Put else right after the } of the if.', "error: 'else' without a previous 'if'")
      if (take('while')) { const c = ask('while', line); return { op: 'while', c, a: stmt(), line } }
      if (take('for')) { if (!take('(')) fail(line, `Line ${line}: for needs ( ) after it.`, 'For example: for (int i = 0; i < 3; i++)', "error: expected '('"); scopes.push({})
        const i = take(';') ? null : isType() ? decl() : (() => { const e = expr(); semi(); return { op: 'do', e, line } })(), c = at(';') ? null : expr(); semi(); const s = at(')') ? null : expr(); close(line)
        const a = stmt(); scopes.pop(); return { op: 'for', i, c, s, a, line } }
      if (take('return')) { const e = at(';') ? null : expr(); semi(); return { op: 'return', e, line } }
      if (take('break')) { semi(); return { op: 'break', line } }
      if (isType()) return decl()
      const e = expr(); semi(); return { op: 'do', e, line }
    }
    const top = []
    while (T[p].k != 'end') {
      const t = T[p]
      if (at('}')) fail(t.line, `Line ${t.line} has an extra }`, 'Every { needs one } and no more.', "error: expected declaration before '}' token")
      if (!isType()) { const g = t.k == 'w' && like(t.v, TYPES); if (g) fail(t.line, `Line ${t.line}: the board does not know the word ${t.v}.`, `Did you mean ${g}? Capital letters matter.`, `error: '${t.v}' does not name a type`)
        fail(t.line, `Line ${t.line} is outside setup and loop.`, 'Instructions go between the { and } of setup or loop.', `error: '${t.v}' does not name a type`) }
      let q = p; while (TYPES.includes(T[q].v)) q++
      if (T[q].k == 'w' && T[q + 1].v == '(') {
        const line = t.line; type(); const name = T[p].v; p += 2; const args = [], outer = scopes, mine = {}
        while (!at(')')) { if (!isType()) close(line); const ty = type(), n = T[p++]; mine[n.v] = 'var'; args.push({ name: n.v, t: kind(ty.t) }); if (!take(',')) break }
        close(line); if (!take('{')) fail(line, `Line ${line} needs a { at the end.`, `The { } hold everything that ${name} does.`, "error: expected '{'")
        scopes = [...outer, mine]; const body = block(); scopes = outer; funcs[name] = { args, body, line }
      } else top.push(decl())
    }
    for (const f of ['setup', 'loop']) if (!funcs[f]) { const g = Object.keys(funcs).find(x => like(x, [f])); fail(g ? funcs[g].line : 1, `The code needs a part called ${f}.`, g ? `Did you mean ${f} on line ${funcs[g].line}? It is written ${g}.` : `Add void ${f}() { } to the code.`, `undefined reference to '${f}'`) }
    return { top, funcs }
  }

  const fit = { i: v => (Math.trunc(v) << 16) >> 16, ui: v => Math.trunc(v) & 65535, l: v => Math.trunc(v) | 0, ul: v => Math.trunc(v) >>> 0, b: v => Math.trunc(v) & 255, o: v => +!!v, f: v => v, s: v => String(v) }
  const RANK = ['i', 'l', 'f', 's'], wide = t => ({ ui: 'l', ul: 'l', b: 'i', o: 'i' })[t] || t

  // io: read(pin) gives 0 to 1023, print(text) gets each finished line
  function machine(prog, io) {
    const pins = {}, m = { t: 0, end: 0, loops: 0, trace: [], out: n => pins[n] || 0 }
    let env = [{}], text = '', cur = []
    const get = n => { for (let i = env.length - 1; i >= 0; i--) if (n in env[i]) return env[i][n] }
    const show = v => v[1] == 'f' ? v[0].toFixed(2) : String(v[0])
    function* ev(e) {
      switch (e.op) {
        case 'n': return [e.v, e.t]
        case 'v': { const b = get(e.name); return [b.v, wide(b.t)] }
        case 'set': { const b = get(e.name), r = yield* ev(e.e), old = [b.v, wide(b.t)]; b.v = fit[b.t](r[0]); return e.old ? old : [b.v, wide(b.t)] }
        case 'u-': { const a = yield* ev(e.a); return [-a[0], a[1]] }
        case 'u+': return yield* ev(e.a)
        case 'u!': return [+!(yield* ev(e.a))[0], 'i']
        case '&&': return [+!!((yield* ev(e.a))[0] && (yield* ev(e.b))[0]), 'i']
        case '||': return [+!!((yield* ev(e.a))[0] || (yield* ev(e.b))[0]), 'i']
        case '?': return (yield* ev(e.a))[0] ? yield* ev(e.b) : yield* ev(e.c)
        case 'call': { const a = []; for (const x of e.args) a.push(yield* ev(x)); return yield* call(e.name, a) }
      }
      const a = yield* ev(e.a), b = yield* ev(e.b), x = a[0], y = b[0], t = RANK[Math.max(RANK.indexOf(a[1]), RANK.indexOf(b[1]))]
      switch (e.op) { case '==': return [+(x == y), 'i']; case '!=': return [+(x != y), 'i']; case '<': return [+(x < y), 'i']; case '>': return [+(x > y), 'i']; case '<=': return [+(x <= y), 'i']; case '>=': return [+(x >= y), 'i'] }
      if (t == 's') return [show(a) + show(b), 's']
      const r = e.op == '+' ? x + y : e.op == '-' ? x - y : e.op == '*' ? x * y : e.op == '/' ? (y || t == 'f' ? x / y : -1) : y ? x % y : 0
      return [fit[t](r), t]
    }
    function* call(n, a) {
      const v = a.map(x => x[0]), u = prog.funcs[n]
      if (u) { const keep = env; if (++call.deep > 60) { call.deep--; return [0, 'i'] } env = [keep[0], {}]; u.args.forEach((g, i) => env[1][g.name] = { v: fit[g.t](v[i] ?? 0), t: g.t }); const r = yield* run(u.body); env = keep; call.deep--; return r?.r || [0, 'i'] }
      switch (n) {
        case 'digitalWrite': pins[v[0]] = v[1] ? 255 : 0; break
        case 'analogWrite': pins[v[0]] = v[1] < 0 || v[1] > 255 ? 255 : Math.trunc(v[1]); break
        case 'analogRead': return [io.read(v[0] < 6 ? v[0] + 14 : v[0]), 'i']
        case 'digitalRead': return [v[0] in pins ? +(pins[v[0]] > 127) : +(io.read(v[0]) > 511), 'i']
        case 'delay': yield { d: Math.max(0, v[0]) }; break
        case 'millis': return [Math.floor(m.t), 'l']
        case 'map': return [Math.trunc((v[0] - v[1]) * (v[4] - v[3]) / ((v[2] - v[1]) || 1)) + v[3], 'l']
        case 'constrain': return [Math.min(Math.max(v[0], v[1]), v[2]), a[0][1]]
        case 'min': case 'max': return [Math[n](...v), a[0][1]]
        case 'abs': return [Math.abs(v[0]), a[0][1]]
        case 'random': { const lo = a.length > 1 ? v[0] : 0, hi = v.at(-1); return [hi > lo ? lo + Math.floor(Math.random() * (hi - lo)) : lo, 'l'] }
        case 'Serial.print': text += show(a[0]); break
        case 'Serial.println': io.print(text + (a[0] ? show(a[0]) : '')); text = ''
      }
      return [0, 'i']
    }
    call.deep = 0
    function* run(s) {
      if (!s) return
      if (s.op == 'block') { env.push({}); let r; for (const x of s.b) if (r = yield* run(x)) break; env.pop(); return r }
      yield s.line
      switch (s.op) {
        case 'decl': for (const v of s.vars) { const r = v.e ? yield* ev(v.e) : [0]; env.at(-1)[v.name] = { v: fit[v.t](r[0]), t: v.t } } return
        case 'do': yield* ev(s.e); return
        case 'if': return yield* run((yield* ev(s.c))[0] ? s.a : s.b)
        case 'return': return { r: s.e ? yield* ev(s.e) : [0, 'i'] }
        case 'break': return { brk: 1 }
        case 'while': while ((yield* ev(s.c))[0]) { const r = yield* run(s.a); if (r?.brk) break; if (r) return r; yield s.line } return
        case 'for': { env.push({}); yield* run(s.i); while (!s.c || (yield* ev(s.c))[0]) { const r = yield* run(s.a); if (r?.brk) break; if (r) { env.pop(); return r } if (s.s) yield* ev(s.s); yield s.line } env.pop() }
      }
    }
    const g = (function* () { for (const d of prog.top) yield* run(d); yield* run(prog.funcs.setup.body); for (;;) { cur = []; yield* run(prog.funcs.loop.body); m.trace = cur; m.loops++; yield 0 } })()
    // Go forward until `stop()` says so. Each instruction takes a tiny bit of time, so a loop with no delay cannot freeze the page.
    const go = (stop, most) => { for (let i = 0; i < most && !stop(); i++) { const { value: y } = g.next(); if (y?.d != null) m.t += y.d; else { m.t += .01; if (y) { cur.push(y); if (cur.length > 400) cur.shift() } } } }
    m.advance = ms => { m.end += ms; go(() => m.t >= m.end, 20000); if (m.t < m.end) m.end = m.t }
    m.passes = n => { const end = m.loops + n; go(() => m.loops >= end, 60000) }
    return m
  }

  // Try a program at several knob positions, in order, without showing it: gives the LED's power (0 to 255) and what was printed
  function probe(prog, knobs, pin) {
    let k = 0, said = []; const m = machine(prog, { read: n => n == pin ? Math.round(k * 1023) : 0, print: s => said.push(s) })
    return knobs.map(x => { k = x; m.passes(3); said = []; m.passes(1); return { led: m.out(9), said: [...said] } })
  }
  const compile = src => { try { return { prog: parse(src) } } catch (e) { if (e.sketch) return { error: e }; throw e } }
  return { compile, machine, probe, K }
})()
