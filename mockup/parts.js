/*
 * Banao mockup parts. Original drawings made for Banao; nothing traced or copied.
 * Units: 10 = one 2.54 mm hole pitch. Every svg string starts at 0,0 and fits w x h.
 * Put BanaoParts.defs once in the page's <svg> (not in a display:none one) for the LED glows.
 *
 * State hooks (all glows start at opacity 0; set the CSS `color` of a glow to recolour it):
 *   led, rgbled  .led-glow .led-lens        uno     .led13 .ledon
 *   pot          .knob, turn with transform="rotate(deg cx cy)" using knob:[cx,cy]
 *   servo        .horn, the same way with horn:[cx,cy]     button  .btn-cap
 */
(function () {
  'use strict';

  var INK = '#141A2C', CREAM = '#FFFAF0';
  // Three flat tones per colour: base, light, dark.
  var BOARD = ['#4566B5', '#6885CC', '#324D92'];
  var GREEN = ['#1B705B', '#3C9079', '#125143'];
  var NAVY = ['#39415A', '#565F7C', '#272D42'];
  var PLASTIC = ['#2B3040', '#4A5168', '#1D2130'];
  var METAL = ['#D8D2C4', '#F1EDE3', '#ABA392'];
  var BREAD = ['#F4EAD6', '#FFFAF0', '#DDCEB0'];
  var RED = ['#BA3627', '#E07F6E', '#8C2519'];
  var YELLOW = ['#FBDC79', '#FFF0BC', '#D6AC3E'];
  var FROST = ['#E9E6EC', '#FFFFFF', '#C3BECB'];
  var SKY = ['#A9C3F5', '#D3E0FB', '#7D9CDB'];
  var FONT = 'Atkinson Hyperlegible Next, Segoe UI, sans-serif';

  // ---- drawing helpers ----------------------------------------------------
  function attrs(fill, stroke, sw) {
    return ' fill="' + (fill || 'none') + '"' +
      (stroke ? ' stroke="' + stroke + '" stroke-width="' + (sw || 1.5) + '" stroke-linejoin="round" stroke-linecap="round"' : '');
  }
  function rect(x, y, w, h, r, fill, stroke, sw) {
    return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + (r || 0) + '"' + attrs(fill, stroke, sw) + '/>';
  }
  function circ(x, y, r, fill, stroke, sw) {
    return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '"' + attrs(fill, stroke, sw) + '/>';
  }
  function path(d, fill, stroke, sw) {
    return '<path d="' + d + '"' + attrs(fill, stroke, sw) + '/>';
  }
  function group(cls, inner, extra) {
    return '<g' + (cls ? ' class="' + cls + '"' : '') + (extra || '') + '>' + inner + '</g>';
  }
  // o: size, anchor, fill, weight, up (true = reads bottom to top)
  function text(x, y, s, o) {
    o = o || {};
    return '<text x="' + x + '" y="' + y + '" font-family="' + FONT + '" font-size="' + (o.size || 7.5) +
      '" font-weight="' + (o.weight || 600) + '" text-anchor="' + (o.anchor || 'middle') + '" fill="' + (o.fill || CREAM) +
      '" pointer-events="none"' + (o.up ? ' transform="rotate(-90 ' + x + ' ' + y + ')"' : '') + '>' + s + '</text>';
  }
  // Metal leg: the centre line ends exactly on the pin.
  function lead(d) {
    return path(d, null, INK, 4) + path(d, null, METAL[0], 1.8);
  }
  function glow(cls, x, y, r, colour) {
    return group(cls,
      '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="currentColor" mask="url(#bp-glow-mask)"/>' +
      '<circle cx="' + x + '" cy="' + y + '" r="' + (r * 0.55) + '" fill="url(#bp-glow-core)"/>',
      ' opacity="0" color="' + colour + '" pointer-events="none"');
  }
  // Header block with straight pins going down to pinY. Labels sit above the block.
  function headerDown(names, x0, blockY, pinY, pins, labelFill) {
    var s = '', i, x, n = names.length;
    for (i = 0; i < n; i++) {
      x = x0 + i * 10;
      pins[names[i]] = [x, pinY];
      s += lead('M' + x + ' ' + (blockY + 4) + 'V' + pinY);
    }
    s += rect(x0 - 5, blockY, n * 10, 8, 1.5, PLASTIC[0], INK, 1.2) + rect(x0 - 3.5, blockY + 1.4, n * 10 - 3, 1.6, 0.8, PLASTIC[1]);
    for (i = 0; i < n; i++) s += text(x0 + i * 10 + 2.6, blockY - 3.5, names[i], { size: 7.5, anchor: 'start', up: true, fill: labelFill });
    return s;
  }
  function trimmer(x, y) { // small blue-white adjuster, 18 square
    return rect(x, y, 18, 18, 2, SKY[0], INK, 1.2) + rect(x + 1.4, y + 13.4, 15.2, 3.2, 1, SKY[2]) +
      circ(x + 9, y + 8.2, 5.4, METAL[0], INK, 1) + path('M' + (x + 6) + ' ' + (y + 8.2) + 'h6M' + (x + 9) + ' ' + (y + 5.2) + 'v6', null, INK, 1.3);
  }
  function smallChip(x, y, w, h) {
    var s = '', i, n = 4, step = w / n;
    for (i = 0; i < n; i++) s += rect(x + step * (i + 0.5) - 1.3, y - 3, 2.6, h + 6, 0.6, METAL[0], INK, 0.7);
    return s + rect(x, y, w, h, 1.5, PLASTIC[0], INK, 1.2) + rect(x + 1.4, y + 1.4, w - 2.8, 2, 0.8, PLASTIC[1]) + circ(x + 3.6, y + h - 3.6, 1.1, METAL[2]);
  }
  function mountHole(x, y, r) {
    return circ(x, y, r + 1.8, METAL[0], INK, 1) + circ(x, y, r - 0.4, BREAD[1], INK, 1);
  }
  function pcb(x, y, w, h, r, c) {
    return rect(x, y, w, h, r, c[0], INK) +
      path('M' + (x + 2) + ' ' + (y + h - 3.6) + 'h' + (w - 4) + 'v.2a2.6 2.6 0 0 1 -2.6 2.6h' + (9.2 - w) + 'a2.6 2.6 0 0 1 -2.6 -2.6z', c[2]) +
      rect(x + r, y + 1.8, w - 2 * r, 1.5, 0.75, c[1]);
  }

  // ---- Uno-compatible board ------------------------------------------------
  function makeUno() {
    var pins = {}, s = '', i, x;
    function socket(px, py) {
      return rect(px - 2.9, py - 2.9, 5.8, 5.8, 1, '#6B738B') + rect(px - 1.8, py - 1.8, 3.6, 3.6, 0.5, '#0B0F1B');
    }
    function strip(names, x0, y) {
      var out = rect(x0 - 5.6, y - 5.6, names.length * 10 + 1.2, 11.2, 1.6, PLASTIC[0], INK, 1.2);
      names.forEach(function (n, k) { pins[n] = [x0 + k * 10, y]; out += socket(x0 + k * 10, y); });
      return out;
    }

    // circuit board, with a warm edge
    s += rect(8, 0.75, 261.25, 208.5, 9, '#D9B98A', INK) + rect(9.6, 2.3, 258, 203.6, 7.6, BOARD[0]) +
      path('M9.6 196v2.3a7.6 7.6 0 0 0 7.6 7.6h242.8a7.6 7.6 0 0 0 7.6 -7.6v-2.3a7.6 7.6 0 0 1 -7.6 5h-242.8a7.6 7.6 0 0 1 -7.6 -5z', BOARD[2]);
    s += mountHole(74, 13, 5) + mountHole(64, 196, 5) + mountHole(259, 62, 5) + mountHole(259, 164, 5);

    // USB socket
    s += rect(0.75, 36, 58, 44, 3, METAL[0], INK) + rect(2, 70, 55.5, 8.8, 2, METAL[2]) + rect(4, 38.4, 51, 3.2, 1.6, METAL[1]) +
      path('M12 50h22M12 62h22', null, METAL[2], 2.4) + rect(47, 47, 4.5, 18, 1.5, METAL[2]);
    // power socket
    s += rect(0.75, 142, 50, 38, 3, PLASTIC[0], INK) + rect(2, 171, 47.5, 7.8, 2, PLASTIC[2]) + rect(4, 144.4, 43.5, 3, 1.5, PLASTIC[1]) +
      rect(35, 143, 2, 36, 0, PLASTIC[2]);
    // reset button
    s += rect(16, 9, 19, 19, 2.5, METAL[0], INK, 1.2) + rect(17.4, 24, 16.2, 2.8, 1, METAL[2]) + circ(25.5, 17.6, 5.4, RED[0], INK, 1.2) +
      path('M22.6 16.2a3.4 3.4 0 0 1 3 -2', null, RED[1], 1.4) + text(38, 21, 'Reset', { size: 7.5, anchor: 'start' });
    // voltage regulator and two capacitors
    s += rect(60, 90, 26, 7, 1, METAL[0], INK, 1) + rect(58, 96, 30, 17, 2, PLASTIC[0], INK, 1.2) + rect(59.6, 97.6, 26.8, 2.2, 1, PLASTIC[1]) +
      [63, 71, 79].map(function (px) { return rect(px, 113, 4, 6, 0.6, METAL[0], INK, 0.8); }).join('');
    [[76, 139], [76, 167]].forEach(function (c) {
      s += rect(c[0] - 12.5, c[1] - 12.5, 25, 25, 3, PLASTIC[0], INK, 1.2) + circ(c[0], c[1], 10.6, METAL[0], INK, 1) +
        path('M' + (c[0] - 9.2) + ' ' + (c[1] + 4.6) + 'a10.3 10.3 0 0 0 18.4 0z', PLASTIC[1]) +
        path('M' + (c[0] - 6.4) + ' ' + (c[1] - 4) + 'a7.6 7.6 0 0 1 5.4 -3.6', null, METAL[1], 1.8);
    });
    // USB helper chip and crystal
    s += rect(73, 46, 24, 24, 1, METAL[0], INK, 0.8) + rect(75.5, 43.5, 19, 29, 1, METAL[0], INK, 0.8) + rect(75.5, 46, 19, 24, 1.5, PLASTIC[0], INK, 1.2) +
      rect(77, 47.6, 16, 2.2, 1, PLASTIC[1]) + circ(79.5, 66, 1.2, METAL[2]);
    s += rect(101, 118, 13, 32, 6.5, METAL[0], INK, 1.2) + path('M104.4 143v-18.4a3.2 3.2 0 0 1 3 -3.2', null, METAL[1], 1.8);

    // main chip
    for (i = 0; i < 14; i++) {
      x = 131 + i * 8.4;
      s += rect(x - 1.6, 119, 3.2, 38, 0.6, METAL[0], INK, 0.8);
    }
    s += rect(124, 123, 124, 30, 2.5, PLASTIC[0], INK) + rect(125.4, 146.4, 121.2, 5.4, 1.4, PLASTIC[2]) + rect(133, 125.2, 112, 2.2, 1.1, PLASTIC[1]) +
      path('M124.75 133a5 5 0 0 1 0 10z', PLASTIC[1], INK, 1) + circ(134, 143.6, 1.6, METAL[2]);

    // tiny surface parts, placed as a quiet rhythm
    [[106, 78], [106, 88], [106, 98]].forEach(function (c) {
      s += rect(c[0] - 5, c[1] - 2.6, 10, 5.2, 0.8, METAL[0], INK, 0.8) + rect(c[0] - 2.6, c[1] - 2.6, 5.2, 5.2, 0, BREAD[2]);
    });
    // six-pin programming header
    s += rect(231, 80, 21, 31, 2, PLASTIC[0], INK, 1.2);
    [0, 1, 2].forEach(function (r) { [0, 1].forEach(function (c) { s += rect(234.4 + c * 10, 83.6 + r * 10, 4, 4, 0.8, YELLOW[2], INK, 0.7); }); });

    s += '<g class="bp-name">' + text(172, 93, 'Banao', { size: 15, weight: 700 }) + '</g>';

    // status lights: dim body always there, lit layer on top
    s += rect(109, 43, 10, 6, 1.2, '#C9A25A', INK, 1) + rect(221, 43, 10, 6, 1.2, '#7FA08F', INK, 1);
    // data lights, under L as on real Uno-size boards
    ['TX', 'RX'].forEach(function (n, i) { s += rect(109, 55 + i * 12, 10, 6, 1.2, '#C9A25A', INK, 1) + text(123, 60.8 + i * 12, n, { anchor: 'start', size: 8 }); });
    s += group('led13', '<circle cx="114" cy="46" r="13" fill="currentColor" mask="url(#bp-glow-mask)"/>' + rect(109, 43, 10, 6, 1.2, '#FFE28A', INK, 1), ' opacity="0" color="#FFC53D" pointer-events="none"');
    s += group('ledon', '<circle cx="226" cy="46" r="13" fill="currentColor" mask="url(#bp-glow-mask)"/>' + rect(221, 43, 10, 6, 1.2, '#A8F5C4', INK, 1), ' opacity="0" color="#5BE38F" pointer-events="none"');

    s += text(123, 48.8, 'L', { anchor: 'start', size: 8 }) + text(217, 48.8, 'ON', { anchor: 'end', size: 8 });

    // sockets, at the real board's positions
    s += strip(['AREF', 'GND.3', '13', '12', '11', '10', '9', '8'], 94, 10);
    s += strip(['7', '6', '5', '4', '3', '2', '1', '0'], 180, 10);
    s += strip(['IOREF', 'RESET', '3V3', '5V', 'GND.1', 'GND.2', 'VIN'], 120, 200);
    s += strip(['A0', 'A1', 'A2', 'A3', 'A4', 'A5'], 200, 200);

    // pin labels
    var pwm = { 3: 1, 5: 1, 6: 1, 9: 1, 10: 1, 11: 1 };
    Object.keys(pins).forEach(function (n) {
      var p = pins[n], label = n.replace(/\.\d$/, '');
      if (p[1] < 100) {
        if (/^\d+$/.test(n)) {
          s += text(p[0], 25.2, label, { size: 7.8 });
          if (pwm[n]) s += path('M' + (p[0] - 3) + ' 30.4q1.5 -2.6 3 -.9t3 -.9', null, CREAM, 1.1);
        } else s += text(p[0] + 2.7, 18.6, label, { anchor: 'end', up: true });
      } else s += text(p[0] + 2.7, 191.4, label, { anchor: 'start', up: true });
    });
    return { name: 'Uno-compatible board', w: 270, h: 210, svg: group('', s), pins: pins };
  }

  // ---- Half-size breadboard --------------------------------------------------
  function makeBreadboard() {
    var W = 330, H = 230, COLS = 30, X0 = 20;
    var rows = { tp: 20, tn: 30, j: 60, i: 70, h: 80, g: 90, f: 100, e: 130, d: 140, c: 150, b: 160, a: 170, bn: 200, bp: 210 };
    var s = '', lips = '', holes = '', c, plus = '#AE231C', minus = '#1D5A86', soft = '#4A5063';
    function hole(id) {
      var m = /^(tp|tn|bp|bn|[a-j])([1-9]\d?)$/.exec(id);
      return m && +m[2] <= COLS ? [X0 + (m[2] - 1) * 10, rows[m[1]]] : null;
    }
    s += rect(0.75, 0.75, W - 1.5, H - 1.5, 7, BREAD[0], INK) +
      path('M2 221v1a5.6 5.6 0 0 0 5.6 5.6h314.8a5.6 5.6 0 0 0 5.6 -5.6v-1a5.6 5.6 0 0 1 -5.6 3h-314.8a5.6 5.6 0 0 1 -5.6 -3z', BREAD[2]) +
      rect(8, 2.6, W - 16, 1.8, 0.9, BREAD[1]);
    s += rect(1.5, 110, W - 3, 10, 0, BREAD[2]) + rect(1.5, 110, W - 3, 2.6, 0, '#C4B28E');
    s += rect(1.5, 43.2, W - 3, 1, 0, BREAD[2]) + rect(1.5, 186.6, W - 3, 1, 0, BREAD[2]);
    s += rect(16, 11.2, 298, 1.6, 0.8, plus) + rect(16, 37.4, 298, 1.6, 0.8, minus) + rect(16, 191.2, 298, 1.6, 0.8, minus) + rect(16, 217.2, 298, 1.6, 0.8, plus);
    Object.keys(rows).forEach(function (r) {
      var y = rows[r];
      for (c = 0; c < COLS; c++) {
        lips += 'M' + (X0 + c * 10 - 3) + ' ' + (y - 3) + 'h6v6h-6z';
        holes += 'M' + (X0 + c * 10 - 2.2) + ' ' + (y - 2.2) + 'h4.4v4.4h-4.4z';
      }
      [9, W - 9].forEach(function (x) {
        if (r.length === 1) s += text(x, y + 2.4, r, { size: 8, fill: soft });
        else {
          var col = r.charAt(1) === 'p' ? plus : minus;
          s += path('M' + (x - 2.6) + ' ' + y + 'h5.2' + (r.charAt(1) === 'p' ? 'M' + x + ' ' + (y - 2.6) + 'v5.2' : ''), null, col, 1.6);
        }
      });
    });
    s += path(lips, '#CDBD9B') + path(holes, '#403C38');
    for (c = 1; c <= COLS; c++) if (c === 1 || c % 5 === 0) {
      s += text(X0 + (c - 1) * 10, 53, c, { size: 7.5, fill: soft }) + text(X0 + (c - 1) * 10, 182.4, c, { size: 7.5, fill: soft });
    }
    return { name: 'Breadboard', w: W, h: H, svg: group('', s), hole: hole };
  }

  // ---- Small parts -----------------------------------------------------------
  // LED lying back on its legs: dome, then a rim (flat = cut flat on the K side).
  function lens(c, cls, flat) {
    return group(cls,
      path('M14 36v-14a11 11 0 0 1 22 0v14z', c[0]) +
      path('M30.5 36v-14a11 11 0 0 0 -4 -10.8a11 11 0 0 1 9.5 10.8v14z', c[2]) +
      path('M14 36v-14a11 11 0 0 1 22 0v14z', null, INK)) +
      path('M18 28v-6a7 7 0 0 1 3.6 -6', null, c[1], 2.4) +
      path(flat ? 'M14.5 36h20.5v7h-20.5a3 3 0 0 1 -3 -3v-1a3 3 0 0 1 3 -3z' : 'M14.5 36h21a3 3 0 0 1 3 3v1a3 3 0 0 1 -3 3h-21a3 3 0 0 1 -3 -3v-1a3 3 0 0 1 3 -3z', c[0], INK) +
      rect(14, 40, flat ? 20 : 22, 1.9, 0.6, c[2]);
  }
  function makeLed() {
    return {
      name: 'LED, red', w: 50, h: 70, pins: { A: [20, 65], K: [30, 65] },
      svg: group('', lead('M22 42v7l-2 4V65') + lead('M30 42V65') + lens(RED, 'led-lens', true) + glow('led-glow', 25, 24, 24, '#FF4B36'))
    };
  }
  function makeRgb() {
    return {
      name: 'RGB LED', w: 50, h: 70, pins: { R: [10, 65], COM: [20, 65], G: [30, 65], B: [40, 65] },
      svg: group('', lead('M17.5 42v4l-7.5 6V65') + lead('M22 42v5l-2 4V65') + lead('M28 42v5l2 4V65') + lead('M32.5 42v4l7.5 6V65') +
        lens(FROST, 'led-lens') + circ(21.4, 30, 1.9, '#BA3627') + circ(25.4, 30, 1.9, '#21886E') + circ(29.4, 30, 1.9, '#2A4BA0') +
        glow('led-glow', 25, 24, 24, '#B46BFF'))
    };
  }
  function makeResistor() {
    var tan = ['#E6CDA0', '#F7E8CB', '#C6A670'];
    var body = 'M20 5.6a4 4 0 0 1 4 -3.4h2.5q2 0 3 1.4h11q1 -1.4 3 -1.4h2.5a4 4 0 0 1 4 3.4v8.8a4 4 0 0 1 -4 3.4h-2.5q-2 0 -3 -1.4h-11q-1 1.4 -3 1.4h-2.5a4 4 0 0 1 -4 -3.4z';
    return {
      name: 'Resistor, 220 ohm', w: 70, h: 20, pins: { 1: [10, 10], 2: [60, 10] },
      svg: group('', lead('M10 10H60') + path(body, tan[0]) + rect(21, 13, 28, 2.6, 1.2, tan[2]) + rect(23, 4.6, 24, 1.6, 0.8, tan[1]) +
        rect(24, 2.4, 3.6, 15.2, 0, '#BA3627') + rect(30.4, 3.7, 3.4, 12.6, 0, '#BA3627') + rect(36, 3.7, 3.4, 12.6, 0, '#6B3D14') + rect(43.4, 2.4, 3.6, 15.2, 0, '#C99A2E') +
        path(body, null, INK))
    };
  }
  function makeButton() {
    return {
      name: 'Push button', w: 40, h: 50, pins: { '1a': [10, 10], '1b': [10, 40], '2a': [30, 10], '2b': [30, 40] },
      svg: group('', lead('M10 16V10') + lead('M30 16V10') + lead('M10 34V40') + lead('M30 34V40') +
        rect(6, 13, 28, 24, 3, PLASTIC[0], INK) + rect(8.2, 15, 23.6, 18.4, 2, METAL[0]) + rect(8.2, 30.6, 23.6, 2.8, 1.2, METAL[2]) +
        [[10.8, 17.6], [29.2, 17.6], [10.8, 29], [29.2, 29]].map(function (p) { return circ(p[0], p[1], 1.2, PLASTIC[1]); }).join('') +
        circ(20, 24.6, 8.4, INK) +
        group('btn-cap', circ(20, 24, 7.6, YELLOW[0], INK, 1.2) + path('M13.7 26.5a6.8 6.8 0 0 0 12.6 0a9 9 0 0 1 -12.6 0z', YELLOW[2]) + path('M15.8 22a4.8 4.8 0 0 1 3.6 -2.8', null, YELLOW[1], 1.6)))
    };
  }
  function makePot() {
    var cx = 40, cy = 35, s = '', i, a, d = '', notches = '';
    s += lead('M20 60V85') + lead('M40 60V85') + lead('M60 60V85');
    s += path('M13 50h54v17a3 3 0 0 1 -3 3h-48a3 3 0 0 1 -3 -3z', '#C99A5B', INK) + rect(14.4, 65.4, 51.2, 3.4, 1.4, '#A2763B') +
      [20, 40, 60].map(function (x) { return circ(x, 64.2, 2.2, METAL[0], INK, 0.9); }).join('');
    s += circ(cx, cy, 33, METAL[0], INK) + path('M8.6 41a32 32 0 0 0 62.8 0a34 34 0 0 1 -62.8 0z', METAL[2]);
    for (i = 0; i <= 10; i++) { // travel marks, 270 degrees
      a = (-135 + i * 27) * Math.PI / 180;
      var r1 = i % 5 ? 26.6 : 25.6;
      d += 'M' + (cx + r1 * Math.sin(a)).toFixed(2) + ' ' + (cy - r1 * Math.cos(a)).toFixed(2) + 'L' + (cx + 29.4 * Math.sin(a)).toFixed(2) + ' ' + (cy - 29.4 * Math.cos(a)).toFixed(2);
    }
    s += path(d, null, INK, 1.4);
    for (i = 0; i < 12; i++) {
      a = i * 30 * Math.PI / 180 + Math.PI / 12;
      notches += 'M' + (cx + 18.4 * Math.sin(a)).toFixed(2) + ' ' + (cy - 18.4 * Math.cos(a)).toFixed(2) + 'L' + (cx + 21.4 * Math.sin(a)).toFixed(2) + ' ' + (cy - 21.4 * Math.cos(a)).toFixed(2);
    }
    s += group('knob', circ(cx, cy, 22.5, BOARD[2], INK) + path(notches, null, BOARD[1], 1.8) + circ(cx, cy, 16, BOARD[0], INK, 1.2) +
      rect(cx - 2, cy - 21, 4, 15, 2, CREAM, INK, 1));
    return { name: 'Potentiometer', w: 80, h: 90, svg: group('', s), pins: { GND: [20, 85], SIG: [40, 85], VCC: [60, 85] }, knob: [cx, cy] };
  }
  function makeBuzzer() {
    return {
      name: 'Buzzer', w: 50, h: 70, pins: { '+': [10, 65], '-': [40, 65] },
      svg: group('', lead('M14 40L10 48V65') + lead('M36 40L40 48V65') +
        circ(25, 25, 23.5, PLASTIC[0], INK) + path('M3.4 30a22.2 22.2 0 0 0 43.2 0a24 24 0 0 1 -43.2 0z', PLASTIC[2]) +
        circ(25, 25, 17, null, PLASTIC[1], 1.6) + circ(25, 25, 5.4, METAL[2], INK, 1.2) + circ(25, 25, 2.6, INK) +
        path('M7.6 17a19.4 19.4 0 0 1 9 -9.4', null, PLASTIC[1], 2) +
        path('M10.4 33.5h7M13.9 30v7', null, CREAM, 1.8) + path('M32.8 33.5h6', null, CREAM, 1.8))
    };
  }

  // ---- Modules -----------------------------------------------------------------
  function makeLdr() {
    var pins = {}, s = pcb(0.75, 14, 48.5, 90, 4, GREEN);
    s += lead('M21 20V28') + lead('M29 20V28');
    s += circ(25, 14, 12.6, '#E9C98F', INK) + path('M13.4 17a12 12 0 0 0 23.2 0a13 13 0 0 1 -23.2 0z', '#C99F5C') +
      path('M17.5 9h13a2.3 2.3 0 0 1 0 4.6h-11a2.3 2.3 0 0 0 0 4.6h13', null, '#A8442F', 1.9);
    s += mountHole(9, 38, 3.4) + trimmer(21, 34) + smallChip(8, 60, 18, 11);
    s += rect(33, 58, 8, 4.6, 1, '#9CC7A8', INK, 0.9) + rect(33, 67, 8, 4.6, 1, '#E0A79C', INK, 0.9);
    s += headerDown(['VCC', 'GND', 'DO', 'AO'], 10, 96, 115, pins);
    return { name: 'Light sensor module', w: 50, h: 120, svg: group('', s), pins: pins };
  }
  function makeIr() {
    var pins = {}, s = '';
    // sender (clear) and receiver (dark) lean over the top edge
    s += lead('M14 22V34') + lead('M22 22V34') + lead('M38 22V34') + lead('M46 22V34');
    s += pcb(0.75, 28, 58.5, 86, 4, NAVY);
    [[18, FROST], [42, PLASTIC]].forEach(function (p) {
      var x = p[0], c = p[1];
      s += path('M' + (x - 9) + ' 26v-15a9 9 0 0 1 18 0v15z', c[0]) + path('M' + (x + 4) + ' 26v-16a9 9 0 0 0 -2.6 -7.6a9 9 0 0 1 7.6 8.6v15z', c[2]) +
        path('M' + (x - 9) + ' 26v-15a9 9 0 0 1 18 0v15z', null, INK) + path('M' + (x - 5.4) + ' 19v-7a5.4 5.4 0 0 1 2.4 -4.4', null, c[1], 2) +
        rect(x - 10.6, 25, 21.2, 6.4, 1.6, c[0], INK);
    });
    s += mountHole(30, 40, 3.6) + trimmer(8, 50) + smallChip(33, 54, 19, 12);
    s += rect(33, 74, 8, 4.6, 1, '#9CC7A8', INK, 0.9) + rect(44, 74, 8, 4.6, 1, '#E0A79C', INK, 0.9);
    s += headerDown(['VCC', 'GND', 'OUT'], 20, 106, 125, pins);
    return { name: 'Infrared sensor module', w: 60, h: 130, svg: group('', s), pins: pins };
  }
  function makeDht() {
    var pins = {}, s = pcb(0.75, 0.75, 58.5, 98, 4, BOARD), r, c;
    s += rect(7, 6, 46, 60, 3.5, SKY[0], INK) + rect(8.4, 60, 43.2, 4.6, 1.6, SKY[2]) + rect(10.5, 8, 39, 1.8, 0.9, SKY[1]);
    for (r = 0; r < 5; r++) for (c = 0; c < 3; c++) s += rect(12.4 + c * 12.4, 14 + r * 9, 10.4, 4.6, 1.4, '#30466F');
    s += headerDown(['VCC', 'DATA', 'GND'], 20, 92, 110, pins);
    return { name: 'Temperature and humidity sensor', w: 60, h: 115, svg: group('', s), pins: pins };
  }
  function makeSonar() {
    var pins = {}, s = pcb(0.75, 0.75, 188.5, 82, 5, BOARD);
    s += mountHole(8.5, 8.5, 3.2) + mountHole(181.5, 8.5, 3.2) + mountHole(8.5, 74, 3.2) + mountHole(181.5, 74, 3.2);
    [44, 146].forEach(function (x) {
      var y = 41, dots = '', i, j, k;
      s += circ(x, y, 32.5, METAL[0], INK) + path('M' + (x - 31) + ' 47a31.4 31.4 0 0 0 62 0a33 33 0 0 1 -62 0z', METAL[2]) +
        path('M' + (x - 27) + ' 31a29 29 0 0 1 14 -16', null, METAL[1], 2.6) + circ(x, y, 23.5, PLASTIC[0], INK);
      for (i = -3; i <= 3; i++) for (j = -3; j <= 3; j++) {
        k = i * i + j * j;
        if (k <= 10) dots += 'M' + (x + i * 6 - 1.5) + ' ' + (y + j * 6 - 1.5) + 'h3v3h-3z';
      }
      s += path(dots, '#6B738B');
    });
    s += rect(82, 8, 26, 12, 6, METAL[0], INK, 1.2) + path('M88 11.4h13', null, METAL[1], 1.8);
    s += headerDown(['VCC', 'TRIG', 'ECHO', 'GND'], 80, 76, 95, pins);
    return { name: 'Distance sensor', w: 190, h: 100, svg: group('', s), pins: pins };
  }
  function makeServo() {
    var cx = 136, cy = 50, s = '';
    // cable: three wires from the case to the plug
    [[40, '#7A4A22', 45], [50, '#BA3627', 50], [60, '#E57800', 55]].forEach(function (w) {
      var d = 'M28 ' + w[0] + 'H38C46 ' + w[0] + ' 46 ' + w[2] + ' 54 ' + w[2] + 'H66';
      s += path(d, null, INK, 5.4) + path(d, null, w[1], 3);
      s += lead('M18 ' + w[0] + 'H10');
    });
    s += rect(14, 34, 17, 32, 2, PLASTIC[0], INK) + rect(15.4, 61.4, 14.2, 3.2, 1, PLASTIC[2]) +
      [40, 50, 60].map(function (y) { return rect(19, y - 2.4, 8, 4.8, 1, PLASTIC[1]); }).join('');
    // mounting ears, then the case
    s += rect(55, 32, 124, 36, 4, NAVY[2], INK) + circ(62.5, 50, 3, BREAD[1], INK, 1.1) + circ(171.5, 50, 3, BREAD[1], INK, 1.1);
    s += rect(70, 25, 94, 50, 4, NAVY[0], INK) + rect(71.5, 68.6, 91, 5, 2, NAVY[2]) + rect(75, 27.2, 84, 1.9, 0.95, NAVY[1]);
    s += circ(cx, cy, 20, NAVY[1], INK, 1.2) + circ(106, cy, 8.5, NAVY[1], INK, 1.2);
    // output arm, pointing up at rest (middle of its travel)
    s += group('horn',
      path('M127 50a9 9 0 0 0 18 0L140.6 10.4a4.6 4.6 0 0 0 -9.2 0z', CREAM, INK) +
      path('M140 50v-6L137.6 9.4a3 3 0 0 0 -1.4 -2.4a4 4 0 0 1 3.4 3.6L143.6 50a7.6 7.6 0 0 1 -8 7.6a8 8 0 0 0 4.4 -7.6z', BREAD[2]) +
      [13, 20.5, 28].map(function (y) { return circ(136, y, 1.5, INK); }).join('') +
      circ(cx, cy, 5, METAL[0], INK, 1.2) + path('M133.4 50h5.2M136 47.4v5.2', null, INK, 1.2));
    return { name: 'Servo motor', w: 180, h: 100, svg: group('', s), pins: { GND: [10, 40], VCC: [10, 50], SIG: [10, 60] }, horn: [cx, cy] };
  }

  window.BanaoParts = {
    defs: '<defs>' +
      '<radialGradient id="bp-glow-fade"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".45" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="bp-glow-core"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>' +
      '<mask id="bp-glow-mask" x="0" y="0" width="1" height="1" maskContentUnits="objectBoundingBox"><circle cx=".5" cy=".5" r=".5" fill="url(#bp-glow-fade)"/></mask>' +
      '</defs>',
    uno: makeUno(),
    breadboard: makeBreadboard(),
    led: makeLed(),
    resistor: makeResistor(),
    button: makeButton(),
    potentiometer: makePot(),
    rgbled: makeRgb(),
    ldr: makeLdr(),
    buzzer: makeBuzzer(),
    hcsr04: makeSonar(),
    dht11: makeDht(),
    ir: makeIr(),
    servo: makeServo()
  };
})();
