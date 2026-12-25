"""The big stepper motor and its driver, the chips with 16 legs, the servo board, the boards with more pins, and the phone screen."""
import math
from kit import board, chip_resistor, disc, lamp, rrect, small_chip
from modules import TABLE, curve, names
from more import side_pins
from inputs import ring
from measuring import SHINE, small, FACE
from small import dip


def nema(m, data):
    n = m.body; top = 60
    for i, c in enumerate(("w.black", "leaf", "blue", "w.red")):
        a, b = 50 + i*10, 61 + i*6; n.item(smooth=60).tube([(10, a, 5), (22, a, 5)], 1.5, "metal", 5); n.item(smooth=60).tube(curve((20, a, 5), (34, a, 5), (34, b, 10), (52, b, 12)), 1.9, c, 6)
    n.item().box(44, 56, 14, 28, 5, 20, "cream", bevel=.8)
    out = [(66, 8), (162, 8), (176, 22), (176, 118), (162, 132), (66, 132), (52, 118), (52, 22)]; mid = [(114 + (x - 114)*.96, 70 + (y - 70)*.96) for x, y in out]
    n.item().prism(out, 0, 14, "metal", bevel=1); n.item().prism(mid, 14, top - 14, "plastic"); lid = n.item(); lid.prism(out, top - 14, top, "metal", bevel=1.2)
    for x, y in ((68, 24), (160, 24), (68, 116), (160, 116)):
        lid.mark(disc(x, y, 4.4, 12), top, "ink"); lid.mark(disc(x, y, 3.4, 12), top + .1, "metal.dark")
    n.item(smooth=50).lathe(114, 70, [(41, top), (41, top + 3), (40, top + 4)], "metal.light", 32); z = top + 5
    s = m.node("state_shaft", (114, 70, z)); s.item().prism([(109, 70), (109, 38), (114, 30), (119, 38), (119, 70)], z, z + 5, "yellow", bevel=.8)
    m.words(lid, top)
    k = s.item(smooth=50); k.lathe(114, 70, [(11, z), (11, z + 6), (6, z + 7), (6, z + 24), (5, z + 25)], "metal", 20); m.pins_at(5)


def a4988(m, data):
    n = m.body; z = 14; it = board(n, 3, 4, 84, 62, 3, z - 5, z, "red"); m.words(it, z, lambda t: t["s"] != "A4988")
    for y in (10, 60):
        n.item().box(5, y - 3.6, 80, 7.2, 4, z - 5, "plastic")
        for i in range(8):
            it.mark(disc(10 + i*10, y, 2.8, 8), z + .1, "metal"); n.item().tube([(10 + i*10, y, 4), (10 + i*10, y, -6)], 1.3, "metal", 4, start=False)
    c = n.item(); c.box(33, 30, 24, 11, z, z + 5, "plastic", bevel=.6); m.words(c, z + 5, lambda t: t["s"] == "A4988")
    t = n.item(smooth=50); t.lathe(74, 35.4, [(5.4, z), (5.4, z + 4), (4.6, z + 5)], "metal", 14); t.mark(rrect(71, 34.8, 6, 1.2), z + 5.1, "ink"); t.mark(rrect(73.4, 32.4, 1.2, 6), z + 5.1, "ink")
    chip_resistor(n, 15, 35.5, z); m.pins_at(z + .4)


def ads1115(m, data):
    small(m, 14, 10, "navy", [(11, 11), (129, 11)]); n = m.body; c = small_chip(n, 52, 14, 36, 18, FACE)
    m.words(n.item(same_as=c), FACE + 6, lambda t: t["s"] == "1115") if c else None
    for x, y in ((34, 18), (34, 30), (106, 24)):
        chip_resistor(n, x, y, FACE)


def pca9685(m, data):
    n, T = m.body, TABLE; it = board(n, 18, 16, 196, 128, 5, T - 5, T, "blue", holes=[(206, 26, 3.2), (206, 78, 3.2), (28, 26, 3.2)]); m.words(it, T, lambda t: t["s"] != "PCA9685"); side_pins(m, ["GND", "OE", "SCL", "SDA", "VCC", "V+"], 40, T)
    s = n.item(); z = T + 20; s.box(90, 18, 40, 24, T, z, "green", r=2, n=2, bevel=1)
    for x in (100, 120):
        s.mark(disc(x, 30, 6.8, 14), z, "ink"); s.mark(disc(x, 30, 5.8, 14), z + .1, "metal"); s.mark([(x-3.8, 28.2), (x-2.6, 26.8), (x+3.8, 31.8), (x+2.6, 33.2)], z + .2, "ink"); n.item().tube([(x, 20, T + 4), (x, 10, T + 4)], 1.5, "metal", 5)
    c = n.item(); c.box(94, 62, 34, 20, T, T + 6, "plastic", bevel=.8); m.words(c, T + 6, lambda t: t["s"] == "PCA9685")
    q = n.item(smooth=50); q.lathe(170, 56, [(15, T), (15, T + 26), (13.6, T + 27.4)], "metal", 20); q.mark([(170 + 13.4*math.cos(math.radians(t)), 56 + 13.4*math.sin(math.radians(t))) for t in range(27, 160, 14)], T + 27.4, "plastic")
    chip_resistor(n, 72, 66, T); chip_resistor(n, 142, 74, T); lamp(m, "on", 66, 78, 9, 5.4, T, "red.dark")
    for y, col in ((110, "yellow"), (120, "red"), (130, "plastic")):
        b = n.item(); b.box(45, y - 4.8, 160, 9.6, T, T + 9, col, bevel=.6); pins = n.item()
        for i in range(16):
            pins.box(48.8 + i*10, y - 1.2, 2.4, 2.4, T + 9, T + 21, "metal.light")
    up = [p["id"] for p in m.layout["pins"] if p["at"][1] > 10]; m.pins_at(T + 5.4); m.pins_at(T + 21, up); m.extras["glow"] = {"on": SHINE}


def nokia(m, data):
    n, T = m.body, TABLE; it = board(n, 1, 18, 118, 116, 5, T - 5, T, "blue", holes=[(9, 26, 3), (111, 26, 3), (9, 126, 3), (111, 126, 3)]); m.words(it, T); n.item().box(20, 21, 80, 8, T, T + 9, "plastic", bevel=.8)
    for i in range(8):
        n.item().tube([(25 + i*10, 23, T + 4), (25 + i*10, 10, T + 4)], 1.5, "metal", 5)
    z = T + 9; f = n.item(); f.box(5, 49, 110, 70, T, z, "metal", r=3, n=2, bevel=1.2); f.mark(rrect(9.5, 54, 101, 60.5, 1.5), z, "ink")
    m.node("state_screen", (60, 84, z)).item(same_as=f).mark(rrect(10.3, 54.8, 99.4, 58.9, 1), z + .1, "#A9BDA4")
    d = m.node("state_display", (60, 84, z)).item(same_as=f); d.mark(rrect(10.3, 54.8, .2, .2, 0), z + .2, "ink")      # dots are drawn on this piece by the browser
    m.pins_at(T + 5.4)


PARTS = dict(nema=nema, a4988=a4988, l293d=dip, hc165=dip, ads1115=ads1115, pca9685=pca9685, nokia=nokia)
