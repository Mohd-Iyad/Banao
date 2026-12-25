"""Thermometers, weather, light, current, magnet, heartbeat, water, shaking, force, GPS and the scale. And the slider, small switches, light bar, screen with four lines and light ring."""
import math
from kit import board, chip, chip_resistor, disc, header, lamp, rrect, small_chip
from modules import FACE, TABLE, clear, lying, names
from inputs import GREEN_LIGHT, legs, ring
from more import side_pins

SHINE = "#FF8A75"


def small(m, w, h, tone, holes=()):
    """A small board, w by h holes with its legs, as small() in src/parts/measuring.ts"""
    it = board(m.body, .75, .75, w*10 - 1.5, h*10 - 16, 4, FACE - 5, FACE, tone, holes=[(x, y, 3) for x, y in holes]); m.words(it, FACE, lambda t: t["s"] not in ("18B20", "R100", "N", "S"), nudge=clear); header(m, names(m), 20, h*10 - 23, h*10 - 5, FACE + 3); m.pins_at(0); return it


def ds18b20(m, data):
    small(m, 6, 9, "navy"); n = m.body; z = FACE + 9; d = n.item(smooth=50); d.lathe(0, 0, [(11.5, 0), (11.5, 23)], "plastic", 20, base=True); lying(d, 30, 32, z); legs(n, (23, 30, 37), 31, 38, z)
    t = n.item(); t.box(17, 13, 26, 16, z + 10, z + 11.9, "plastic", bevel=.6); m.words(t, z + 11.9, lambda q: q["s"] == "18B20", nudge=lambda q: (0, -1))


def bme280(m, data):
    small(m, 7, 9, "blue", [(11, 11), (59, 11)]); n = m.body; b = n.item(); b.box(25, 10, 20, 20, FACE, FACE + 8, "metal", r=1.8, n=2, bevel=1); b.mark(disc(40, 15, 1.8, 12), FACE + 8, "ink"); chip_resistor(n, 13, 28, FACE); chip_resistor(n, 57, 28, FACE)


def lightmeter(m, data):
    small(m, 8, 9, "blue", [(11, 11), (69, 11)]); n = m.body; b = n.item(); b.box(30, 10, 20, 20, FACE, FACE + 7, "frost", r=1.8, n=2, bevel=1); b.mark(rrect(35, 15, 10, 10, 1), FACE + 7, "plastic"); chip_resistor(n, 18, 28, FACE); chip_resistor(n, 62, 28, FACE)


def currentmeter(m, data):
    small(m, 9, 10, "navy", [(11, 11), (79, 11)]); n = m.body; small_chip(n, 20, 14, 18, 14, FACE); n.item().box(48, 12, 22, 14, FACE, FACE + 5, "metal", r=1.4, n=2, bevel=.6)
    b = n.item(); b.box(53, 11.7, 12, 14.6, FACE + 4, FACE + 5.6, "plastic"); m.words(b, FACE + 5.6, lambda t: t["s"] == "R100"); chip_resistor(n, 29, 38, FACE)


def thermistor(m, data):
    small(m, 6, 9, "red"); n = m.body; z = FACE + 9; legs(n, (26, 34), 18, 36, z); n.item(smooth=60).lathe(30, 14, [(3, z - 8), (7, z - 6), (8.6, z), (7, z + 6), (3, z + 8), (.3, z + 8.6)], "plastic", 18); chip_resistor(n, 47, 34, FACE)


def magnet(m, data):
    small(m, 7, 10, "board"); n = m.body; z = FACE + 8; b = n.item(); b.prism([(17, 40), (17, 29), (21, 25), (39, 25), (43, 29), (43, 40)], FACE + 3, FACE + 13, "plastic", bevel=1); legs(n, (23, 30, 37), 39, 47, z); chip_resistor(n, 56, 54, FACE); lamp(m, "on", 52, 40, 9, 5.4, FACE, "red.dark")
    s = m.node("state_magnet", (30, 10, FACE + 14)); q = s.item(); q.box(2, 3, 28, 15, FACE + 6, FACE + 20, "red", bevel=1); r = s.item(); r.box(30, 3, 28, 15, FACE + 6, FACE + 20, "blue", bevel=1); m.words(q, FACE + 20, lambda t: t["s"] == "N"); m.words(r, FACE + 20, lambda t: t["s"] == "S"); m.extras["glow"] = {"on": SHINE}


HEART = [(30, 35), (24, 30.4), (19, 25.4), (16.4, 21), (16, 17), (17.4, 13), (20.6, 10.8), (24.6, 10.8), (28, 12), (30, 14.6), (32, 12), (35.4, 10.8), (39.4, 10.8), (42.6, 13), (44, 17), (43.6, 21), (41, 25.4), (36, 30.4)]


def pulse(m, data):
    it = small(m, 6, 9, "plastic"); ring(it, 30, 22, 17.8, 1.6, FACE + .1, "metal"); h = m.node("state_heart", (30, 22, FACE)).item(); h.prism(HEART, FACE, FACE + 2, "red.dark", "red"); h.mark(disc(30, 21, 3, 14), FACE + 2.1, "#5BE38F")
    f = m.node("state_finger", (30, 4, FACE)).item(smooth=60); f.tube([(30, y, FACE + 12 + max(0, -y)*.25) for y in (24, 21, 14, 0, -20, -34)], [4, 8.6, 10.4, 10.8, 11, 11], "tan.light", 14, start=True)


BANDS = [70, 57, 44, 31, 18]


def water(m, data):
    it = small(m, 6, 14, "red")
    for i in range(6):
        it.mark(rrect(8.8 + i*8, 12, 2.4, 68), FACE, "metal.light")
    chip_resistor(m.body, 47, 90, FACE)
    for i, y in enumerate(BANDS):
        m.node(f"state_w{i}", (30, y + 6.5, FACE)).item().box(3, y, 54, 13, FACE, FACE + 3, "sky", bevel=.8)


def vibration(m, data):
    small(m, 7, 10, "board"); n = m.body; z = FACE + 8.5; d = n.item(smooth=50); d.tube([(16, 20, z), (17.5, 20, z), (52.5, 20, z), (54, 20, z)], [6.5, 8, 8, 6.5], "plastic", 16); small_chip(n, 16, 40, 16, 9, FACE); lamp(m, "on", 52, 38, 9, 5.4, FACE, "lamp_on")
    s = m.node("state_shake", (35, 20, z))
    for side in (-1, 1):
        for r in (31, 37):
            s.item(smooth=60).tube([(35 + side*r*math.cos(math.radians(t)), 20 + r*.5*math.sin(math.radians(t)), z) for t in range(-50, 51, 20)], 1.4, "yellow", 6)
    m.extras["glow"] = {"on": GREEN_LIGHT}


def force(m, data):
    n = m.body; z = 3; b = n.item(smooth=50); b.lathe(25, 22, [(21, 1), (21, z)], "frost", 32); b.mark(disc(25, 22, 16.5, 28), z, "plastic")
    for y, w in ((16, 11), (22, 13), (28, 11)):
        b.mark(rrect(25 - w, y - .7, 2*w, 1.4), z + .1, "plastic.light")
    t = n.item(); t.box(17, 40, 16, 26, 1, z, "frost"); t.mark(rrect(21, 41, 2, 25), z, "metal.dark"); t.mark(rrect(27, 41, 2, 25), z, "metal.dark")
    for x in (20, 30):
        n.item(smooth=60).tube([(x, 62, 3), (x, 84, 3), (x, 85, 0), (x, 85, -6)], 1.35, "metal", 6)
    s = m.node("state_press", (25, 22, z)).item(smooth=50); s.lathe(25, 22, [(13, z + 1), (13, z + 5), (11, z + 7)], "yellow", 24); m.pins_at(0)


def gps(m, data):
    small(m, 8, 12, "blue"); n = m.body; b = n.item(); b.box(17, 9, 46, 46, FACE, FACE + 12, "tan", r=2.4, n=2, bevel=1); c = n.item(); c.box(25, 17, 30, 30, FACE + 11, FACE + 13, "metal", r=1.4, n=2); c.mark(disc(43, 35, 2.4, 14), FACE + 13, "metal.dark"); lamp(m, "on", 64, 62, 9, 5.4, FACE, "red.dark"); chip_resistor(n, 15, 66, FACE); m.extras["glow"] = {"on": SHINE}


def loadcell(m, data):
    n, T = m.body, TABLE; it = board(n, 18, 22, 78, 66, 4, T - 5, T, "green"); m.words(it, T, lambda t: t["s"] != "g"); side_pins(m, names(m), 40, T); small_chip(n, 60, 40, 18, 30, T)
    for y, col in ((45, "red"), (55, "plastic"), (65, "frost")):
        n.item(smooth=60).tube([(91, y, T + 1), (100, y, T + 3), (120, 52 + (y - 45)*.7, 8), (138, 52 + (y - 45)*.7, 8)], 1.5, col, 6)
    bar = n.item(); bar.box(134, 48, 120, 22, 4, 17, "metal", r=2, n=2, bevel=.8); n.item().box(134, 46, 26, 26, 0, 4, "plastic"); z = 20
    p = m.node("state_plate", (196, 59, z)); d = p.item(smooth=50); d.lathe(196, 59, [(12, 17), (12, z), (50, z), (50, z + 3), (48.6, z + 4)], ["metal", "bread.dark", "bread", "bread.light"], 36); ring(d, 196, 59, 45, 1.6, z + 4.1, "bread.dark", 36)
    w = m.node("state_weight", (196, 59, z)); g = w.item(smooth=50); g.lathe(196, 59, [(25, z + 4.2), (25, z + 26), (23, z + 28), (8, z + 28), (8, z + 32), (11, z + 34), (11, z + 38), (9, z + 40)], "navy", 28); m.words(g, z + 40, lambda t: t["s"] == "g"); m.pins_at(T + 5.4)


def slidepot(m, data):
    n = m.body; b = n.item(); b.box(3, 8, 114, 30, 2, 14, "metal", r=3, n=2, bevel=1.2); b.mark(rrect(16, 20, 88, 6, 3), 14, "plastic")
    for x in (20, 60, 100):
        n.item(smooth=60).tube([(x, 34, 3), (x, 54, 3), (x, 55, 2), (x, 55, -6)], 1.35, "metal", 6)
    k = m.node("state_knob", (23, 23, 14)); k.item().box(21, 20.6, 4, 4.8, 12, 20, "metal"); c = k.item(); c.box(15, 11, 16, 24, 18, 32, "navy", r=2.4, n=2, inset=1, bevel=1); c.mark(rrect(22, 13.5, 2.4, 19, 1), 32, "cream"); m.pins_at(0)


def two_rows(m, count):
    m.pins_at(0)
    for x in range(1, count + 1):
        for y, d in ((10, 1), (40, -1)):
            m.body.item().tube([(x*10, y + 4*d, 5), (x*10, y, 5), (x*10, y, -6)], 1.2, "metal", 4)


def dip(m, data):
    two_rows(m, 8); b = m.body.item(); b.box(3, 12, 84, 26, 1, 12, "blue", r=2, n=2, bevel=.8); m.words(b, 12)
    for n in range(1, 9):
        b.mark(rrect(n*10 - 3, 16, 6, 12, 1, 1), 12, "ink"); m.node(f"state_s{n}", (n*10, 24.7, 12)).item().box(n*10 - 2.4, 22, 4.8, 5.4, 10, 15, "cream", bevel=.5)


def lcd2004(m, data):
    n, T = m.body, TABLE; it = board(n, 18, 4, 340, 182, 5, T - 5, T, "green", holes=[(27, 13, 4), (349, 13, 4), (27, 177, 4), (349, 177, 4)]); m.words(it, T); side_pins(m, names(m), 50, T)
    x, y, w, h = data["lcd20"]; z = T + 14; f = n.item(); f.box(x - 20, y - 33, w + 38, h + 52, T, z, "plastic", r=4, n=2, bevel=1.4)
    s = m.node("state_screen", (x + w/2, y + h/2, z)).item(); s.mark(rrect(x - 13, y - 14, w + 24, h + 14, 3.6), z, "socket"); s.mark(rrect(x - 11, y - 12, w + 20, h + 10, 2), z + .1, "#264A9C:2")
    d = m.node("state_display", (x + w/2, y + h/2, z + .2)).item(same_as=s); d.mark(rrect(x - 10, y - 11, .5, .5), z + .1, "#264A9C:2"); m.pins_at(T + 5.4)


def neoring(m, data):
    n, T = m.body, TABLE; it = board(n, 18, 58, 54, 56, 4, T - 5, T, "navy"); m.words(it, T); side_pins(m, names(m), 70, T); b = n.item(smooth=20); q = lambda r, a: (140 + r*math.sin(a), 90 - r*math.cos(a)); k = 48
    for i in range(k):
        a, c = 2*math.pi*i/k, 2*math.pi*(i + 1)/k; b.mark([q(43, a), q(81, a), q(81, c), q(43, c)], T + .2, "navy")
        for r, g, u in ((81, a, c), (43, c, a)):
            p, o = q(r, g), q(r, u); b.face([(*p, T - 5), (*o, T - 5), (*o, T + .2), (*p, T + .2)], "edge")
    for i in range(16):
        x, y = q(62, i*math.pi/8); n.item().box(x - 7, y - 7, 14, 14, T, T + 5, "frost", bevel=.6); m.node(f"state_p{i}", (x, y, T + 5)).item().mark(disc(x, y, 5.4, 16), T + 5.1, "frost.dark")
    b.mark([(136, 11), (145, 15), (136, 19)], T + .4, "copper.light"); m.pins_at(T + 5.4)


PARTS = dict(ds18b20=ds18b20, bme280=bme280, lightmeter=lightmeter, currentmeter=currentmeter, thermistor=thermistor, magnet=magnet, pulse=pulse, water=water, vibration=vibration, force=force, gps=gps, loadcell=loadcell, slidepot=slidepot, dip=dip, lcd2004=lcd2004, neoring=neoring)
