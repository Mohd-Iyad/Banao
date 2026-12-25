"""The turning knob with clicks, the DHT22, and the small boards for touch, sound, flame and rain."""
import math
from kit import board, chip_resistor, disc, header, lamp, rrect, small_chip, trimmer
from modules import FACE, bend, clear, lying, names

GREEN_LIGHT = "#5BE38F"
round_ = lambda r, z, n=5: [(r*math.cos(math.radians(t)), z + r*math.sin(math.radians(t))) for t in [90*i/n for i in range(n + 1)]]


def encoder(m, data):
    n = m.body; it = board(n, .75, .75, 98.5, 113, 5, FACE - 5, FACE, "navy", holes=[(8.5, 87, 3.2), (91.5, 87, 3.2)]); m.words(it, FACE, nudge=clear)
    for side in (-1, 1):      # the arrows, as on the drawing
        p = lambda t, r: (50 + side*r*math.sin(math.radians(t)), 45 - r*math.cos(math.radians(t)))
        for t in range(56, 100, 11):
            it.mark([p(t, 37), p(t + 11, 37), p(t + 11, 41), p(t, 41)][::side], FACE, "yellow")
        it.mark([p(98, 31.5), p(98, 46.5), p(116, 39)][::side], FACE, "yellow")
    z = FACE + 14; n.item().box(24, 17, 52, 58, FACE, z, "metal", r=3, n=2, bevel=1.4); n.item(smooth=50).lathe(50, 45, [(11, z), (11, z + 9)], "metal.light", 20)
    k = m.node("state_knob", (50, 45, z + 5)); c = k.item(smooth=40); c.lathe(50, 45, [(23, z + 5), (24, z + 7), (22, z + 38), (20, z + 40)], "board", 28); c.mark(rrect(48, 25, 4, 18, 1.8), z + 40, "yellow")
    for i in range(12):
        a = math.radians(i*30 + 15); x, y = 50 + 22.6*math.sin(a), 45 - 22.6*math.cos(a); k.item().box(x - 1.3, y - 1.3, 2.6, 2.6, z + 8, z + 34, "board.light")
    header(m, names(m), 30, 106, 125, FACE + 3); m.pins_at(0)


def dht22(m, data):
    n = m.body; it = board(n, .75, .75, 58.5, 98, 4, FACE - 5, FACE, "board"); m.words(it, FACE, nudge=clear)
    z = FACE + 26; b = n.item(); b.box(5, 4, 50, 62, FACE, z, "frost", r=3.5, bevel=1.2)
    for r in range(6):
        for c in range(4):
            b.mark(rrect(10 + c*10.6, 9 + r*8.4, 8.2, 4.2, 1.4, 1), z, "#4A5168:2")
    header(m, names(m), 20, 92, 110, FACE + 3); m.pins_at(0)


def ring(it, x, y, r, w, z, col, n=24):
    for i in range(n):
        a, b = 2*math.pi*i/n, 2*math.pi*(i + 1)/n; it.mark([(x + q*math.cos(t), y + q*math.sin(t)) for q, t in ((r, a), (r, b), (r - w, b), (r - w, a))][::-1], z, col)


def touch(m, data):
    n = m.body; it = board(n, .75, .75, 58.5, 74, 4, FACE - 5, FACE, "red"); m.words(it, FACE, nudge=clear)
    ring(it, 28, 25, 19.3, 1.8, FACE, "bread.light"); it.mark(disc(28, 25, 14.5, 28), FACE, "red.light"); ring(it, 28, 25, 9, 1.8, FACE + .1, "bread.light", 18)
    t = m.node("state_touch", (28, 25, FACE)).item(); t.mark(disc(28, 25, 16.4, 28), FACE + .3, "yellow"); ring(t, 28, 25, 9, 2, FACE + .4, "yellow.dark", 18)
    lamp(m, "on", 46.5, 4.6, 9, 5.4, FACE, "lamp_on"); header(m, names(m), 20, 67, 85, FACE + 3); m.pins_at(0); m.extras["glow"] = {"on": GREEN_LIGHT}


def legs(n, xs, y0, y1, z):
    for x in xs:
        n.item().tube(bend((x, y0, z), (x, y1 - 1, z), (x, y1 - 1, FACE - 1), 2, 2), 1.3, "metal", 5)


def sound(m, data):
    n = m.body; it = board(n, .75, 28, 68.5, 91, 4, FACE - 5, FACE, "board"); m.words(it, FACE, nudge=clear)
    z = FACE + 17; d = n.item(smooth=50); d.lathe(0, 0, [(17, 0), (17, 21), (15.5, 23), (11.5, 23), (11.5, 21.6)], ["metal"]*4 + ["plastic"], 28, base=True); d.c[-1] = "plastic"; lying(d, 35, 32, z); legs(n, (29, 41), 31, 38, z)
    w = m.node("state_loud", (35, 9, z)); w.item(smooth=60)
    for r in (13, 20):      # waves of sound in front of it
        for side in (-1, 1):
            w.item(smooth=60).tube([(35 + side*r*math.sin(math.radians(t)), 8 - r*math.cos(math.radians(t)) + 8, z) for t in range(12, 61, 12)], 1.5, "yellow", 6)
    trimmer(n, 9, 48, FACE); small_chip(n, 33, 48, 26, 14, FACE); chip_resistor(n, 26, 80.7, FACE); lamp(m, "on", 44, 72, 9, 5.4, FACE, "lamp_on"); header(m, names(m), 20, 111, 130, FACE + 3); m.pins_at(0); m.extras["glow"] = {"on": GREEN_LIGHT}


def flame(m, data):
    n = m.body; it = board(n, .75, 36, 68.5, 83, 4, FACE - 5, FACE, "navy"); m.words(it, FACE, nudge=clear)
    z = FACE + 9; d = n.item(smooth=50); d.lathe(0, 0, [(12, 0), (12, 6), (10, 6), (10, 17)] + round_(10, 17)[1:], "plastic", 20, base=True); lying(d, 35, 37, z); legs(n, (30, 40), 36, 43, z)
    f = m.node("state_fire", (35, 0, 0)); f.item(smooth=60).lathe(35, -4, [(5, 2), (10, 8), (11, 15), (8, 25), (3.5, 35), (.4, 43)], "copper.light", 14, base=True); f.item(smooth=60).lathe(35, 4.5, [(3, 4), (5, 9), (4.4, 15), (1.6, 23), (.3, 27)], "yellow", 10, base=True)
    trimmer(n, 9, 50, FACE); small_chip(n, 33, 50, 26, 14, FACE); chip_resistor(n, 26, 81.7, FACE); lamp(m, "on", 44, 73, 9, 5.4, FACE, "lamp_on"); header(m, names(m), 20, 111, 130, FACE + 3); m.pins_at(0); m.extras["glow"] = {"on": GREEN_LIGHT, "fire": [35, -4, 20]}


DROPS = [(14, 12), (38, 20), (56, 10), (22, 40), (52, 44), (36, 62), (12, 66), (58, 72)]      # as DROPS in src/parts/module-sensors.ts


def rain(m, data):
    n = m.body; p = board(n, .75, .75, 68.5, 94, 4, FACE - 5, FACE, "green")
    for i in range(5):
        p.mark(rrect(8.8 + i*12, 14, 2.4, 72), FACE, "metal.light"); p.mark(rrect(14.8 + i*12, 8, 2.4, 72), FACE, "metal.light")
    p.mark(rrect(6, 84.8, 58, 2.4), FACE + .05, "metal.light"); p.mark(rrect(10, 6.8, 54, 2.4), FACE + .05, "metal.light")
    for x in (30, 40):
        n.item(smooth=60).tube([(x, 90, FACE + 1), (x, 95, FACE + 4), (x, 104, FACE + 4), (x, 109, FACE + 1)], 1.4, "metal", 6)
    for i, (x, y) in enumerate(DROPS):
        m.node(f"state_drop{i}", (x, y + 8, FACE)).item(smooth=60).lathe(x, y + 8, [(5.6, FACE), (5, FACE + 2), (2.8, FACE + 3.6), (.3, FACE + 4.2)], "sky", 12)
    it = board(n, .75, 104, 68.5, 70, 4, FACE - 5, FACE, "board"); m.words(it, FACE, nudge=clear)
    trimmer(n, 9, 112, FACE); small_chip(n, 33, 112, 26, 12, FACE); chip_resistor(n, 26, 140.7, FACE); lamp(m, "on", 44, 131, 9, 5.4, FACE, "lamp_on"); header(m, names(m), 20, 166, 185, FACE + 3); m.pins_at(0); m.extras["glow"] = {"on": GREEN_LIGHT}


def speaker(m, data):
    n = m.body; it = board(n, .75, 84, 78.5, 42, 4, FACE - 5, FACE, "navy"); m.words(it, FACE, nudge=clear); small_chip(n, 30, 89, 16, 12, FACE)
    c = n.item(smooth=50); c.lathe(40, 36, [(33, 1), (33, 14), (31, 16)], "plastic", 32); c.mark(disc(40, 36, 28, 32), 16, "ink"); c.mark(disc(40, 36, 26.6, 32), 16.1, "board.light"); c.mark(disc(40, 36, 21, 28), 16.2, "plastic"); c.mark(disc(40, 36, 19.6, 28), 16.3, "board.light")
    n.item(smooth=50).lathe(40, 36, [(10, 15), (9, 18), (5, 20), (.4, 20.6)], "metal", 20)
    for x0, x1, col in ((58, 60, "red"), (50, 50, "plastic")):
        n.item(smooth=60).tube([(x0, 62, 8), (x0 + 4, 74, 12), (x1, 88, FACE + 2)], 1.6, col, 6)
    s = m.node("state_sound", (40, 36, 12))
    for side in (0, 180):
        for r in (38, 46):
            s.item().tube([(40 + r*math.cos(math.radians(side+t)), 36 + r*math.sin(math.radians(side+t)), 12) for t in range(-32, 33, 16)], 1.4, "yellow.dark", 4)
    header(m, names(m), 10, 112, 130, FACE + 3); m.pins_at(0)


PARTS = dict(speaker=speaker, encoder=encoder, dht22=dht22, touch=touch, sound=sound, flame=flame, rain=rain)
