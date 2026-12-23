"""Parts with many buttons, the newer lights, the stepper motor and the Bluetooth module with its phone. They all stand on the table."""
import math
from kit import board, disc, lamp, rrect, small_chip
from modules import TABLE, curve, names
from more import GREEN_LIGHT, glass, side_pins

SHINE = "#FF8A75"


def far_pins(m, y0, end, T):
    """Black strip with straight pins that point to the front or to the back, up to `end`."""
    n = m.body; xs = [p["at"][0]*10 for p in m.layout["pins"]]; mid = y0 + 4
    n.item().box(min(xs) - 5, y0, max(xs) - min(xs) + 10, 8, T, T + 9, "plastic", bevel=.8)
    for x in xs:
        n.item().tube([(x, mid, T + 4), (x, end, T + 4)], 1.5, "metal", 5)


def cap(m, g, z, shape, col, high):
    """One button that can go down, with its sign on top."""
    x, y = g["at"][0]*10, g["at"][1]*10
    it = m.node("state_" + g["control"], (x, y, z)).item(); it.prism(shape(x, y), z, z + high, col)
    m.words(it, z + high, lambda t: abs(t["x"] - x) < 1 and 0 < t["y"] - y < 8)
    return it


def pin_word(m):
    ids = [p["id"] for p in m.layout["pins"]]
    return lambda t: t["s"] in ids or t["s"] == "-" or t["s"] == "+"


def keypad(m, data):
    n, T = m.body, TABLE; rib = n.item(); rib.box(36, 140, 82, 44, 0, T - 2, "copper.dark"); m.words(rib, T - 2, pin_word(m))
    n.item().box(2, 2, 146, 146, 0, T, "navy", r=7, bevel=1)
    for i, g in enumerate(m.layout["grab"]):
        cap(m, g, T, lambda x, y: rrect(x - 14, y - 14, 28, 28, 4, 1), "red" if i % 4 == 3 or i > 11 and i != 13 else "blue", 4)
    far_pins(m, 182, 200, T - 3); m.pins_at(T + 2.4)


ARROWS = {"kUp": [(0, -4.5), (5, 3.5), (-5, 3.5)], "kDown": [(0, 4.5), (5, -3.5), (-5, -3.5)], "kLeft": [(-4.5, 0), (3.5, -5), (3.5, 5)], "kRight": [(4.5, 0), (-3.5, -5), (-3.5, 5)]}


def remote(m, data):
    n, T = m.body, TABLE; it = board(n, 8, 130, 44, 58, 4, T - 5, T, "navy"); m.words(it, T, pin_word(m))
    n.item().box(15, 140, 30, 26, T, T + 8, "plastic", r=3, n=2, bevel=1)
    n.item(smooth=50).lathe(30, 153, [(9.5*math.cos(math.radians(t)), T + 8 + 7*math.sin(math.radians(t))) for t in (0, 40, 75)], "plastic.light", 12)
    far_pins(m, 184, 200, T)
    z = 18; n.item().box(62, 8, 96, 196, 0, z, "plastic", r=10, n=3, bevel=2); m.node("state_eye", (110, 5, 9)).item().box(100, 2, 20, 8, 4, 14, "plastic.dark", r=2, n=2, bevel=1)
    for g in m.layout["grab"]:
        k = g["control"]; it = cap(m, g, z, lambda x, y: disc(x, y, 10.6, 10), "red" if k == "kOK" else "blue" if k in ARROWS else "frost", 3.4)
        if k in ARROWS:
            it.mark([(g["at"][0]*10 + a, g["at"][1]*10 + b) for a, b in ARROWS[k]], z + 3.4, "cream")
    s = m.node("state_send", (30, 90, 12))
    for pts in (curve((36, 100, 12), (34, 84, 12), (42, 68, 12), (54, 60, 12), n=4), curve((24, 92, 12), (22, 72, 12), (34, 54, 12), (48, 46, 12), n=4)):
        s.item(smooth=60).tube(pts, 1.6, "red.light", 4)
    m.pins_at(T + 5.4)


def lcd16(m, data):
    n, T = m.body, TABLE; it = board(n, 4, 14, 302, 150, 5, T - 5, T, "green", holes=[(13, 154, 4), (297, 154, 4), (297, 24, 4), (13, 24, 4)]); m.words(it, T)
    far_pins(m, 17, 10, T); glass(m, -22, 37); m.pins_at(T + 5.4)


def neopixel(m, data):
    n, T = m.body, TABLE; it = board(n, 18, 6, 224, 48, 4, T - 5, T, "navy"); m.words(it, T); side_pins(m, ["GND", "DIN", "5V"], 20, T)
    n.item().box(230, 15, 8, 30, T, T + 9, "plastic", bevel=.8)
    for y in (20, 30, 40):
        n.item().tube([(237, y, T + 4), (250, y, T + 4)], 1.5, "metal", 5)
    for i in range(8):
        x, y = 70 + i*17, 30; n.item().box(x - 7, y - 7, 14, 14, T, T + 4, "frost", bevel=.6)
        m.node("state_p%d" % i, (x, y, T + 4)).item().mark(disc(x, y, 5, 16), T + 4, "frost.dark")
    m.pins_at(T + 5.4)


def matrix(m, data):
    n, T = m.body, TABLE; it = board(n, 4, 14, 132, 152, 5, T - 5, T, "green"); m.words(it, T); far_pins(m, 17, 10, T); small_chip(n, 104, 26, 22, 14, T)
    z = T + 16; f = n.item(); f.box(15, 51, 110, 110, T, z, "plastic", r=3, n=2, bevel=1); d = m.node("state_display", (70, 106, z)).item(same_as=f)
    for r in range(8):
        for c in range(8):
            d.mark(rrect(24.5 + c*13 - 4.8, 60.5 + r*13 - 4.8, 9.6, 9.6, 1.6, 1), z, "plastic.light")
    m.pins_at(T + 5.4)


def stepper(m, data):
    n, T = m.body, TABLE; it = board(n, 18, 12, 92, 126, 5, T - 5, T, "green"); m.words(it, T); side_pins(m, ["IN1", "IN2", "IN3", "IN4", "-", "+"], 40, T)
    small_chip(n, 56, 58, 34, 18, T); n.item().box(98, 52, 14, 46, T, T + 10, "metal", bevel=.8)
    for i, c in enumerate(("w.orange", "yellow", "red.light", "blue.light", "w.red")):
        a, b = 59 + i*8, 67 + i*4; n.item(smooth=60).tube(curve((110, a, T + 6), (132, a, T + 6), (132, b, 12), (154, b, 12)), 1.9, c, 6)
    for i in range(1, 5):
        lamp(m, "c%d" % i, 34 + i*14, 24, 9, 6, T, "red.dark")
    top = 44; n.item().box(150, 64, 14, 22, 4, 24, "blue.dark", bevel=.8)
    for x, y in ((169, 38), (243, 112)):      # the ears with the screw holes
        e = n.item(); e.lathe(x, y, [(8, top - 6), (8, top - 3)], "metal", 14); e.mark(disc(x, y, 3.6, 10), top - 3, "ink")
    b = n.item(smooth=50); b.lathe(206, 75, [(51, 0), (51, top - 2), (49, top)], "metal", 36)
    n.item(smooth=50).lathe(206, 75, [(20, top), (20, top + 5), (19, top + 6)], "metal.light", 24)
    z = top + 7; s = m.node("state_shaft", (206, 75, z)); s.item().prism([(202, 75), (202, 36), (206, 28), (210, 36), (210, 75)], z, z + 5, "yellow", bevel=.8)
    k = s.item(); k.lathe(206, 75, [(9, z), (9, z + 8), (8, z + 9)], "yellow", 18); k.mark(disc(206, 75, 4, 12), z + 9, "metal"); k.mark(rrect(203, 74.3, 6, 1.4), z + 9.1, "ink")
    m.pins_at(T + 5.4); m.extras["glow"] = {"c%d" % i: SHINE for i in range(1, 5)}


def bluetooth(m, data):
    n, T = m.body, TABLE; it = board(n, 18, 22, 92, 88, 4, T - 5, T, "blue"); m.words(it, T, pin_word(m)); side_pins(m, names(m), 40, T)
    c = n.item(); c.box(62, 30, 42, 72, T, T + 3, "green", bevel=.5); n.item().box(68, 58, 28, 24, T + 3, T + 8, "metal", bevel=.7)
    for x, y, w, h in ((66, 36, 2, 16), (66, 36, 8, 2), (74, 36, 2, 14), (74, 48, 8, 2), (82, 36, 2, 14), (82, 36, 8, 2), (90, 36, 2, 14), (90, 48, 8, 2), (98, 36, 2, 14)):
        c.mark(rrect(x - 1, y - 1, w, h), T + 3, "yellow.dark")
    lamp(m, "on", 72, 90, 9, 5.4, T + 3, "red.dark")
    a = m.node("state_air", (128, 66, 14))
    for r, t in ((26, 38), (38, 39)):
        a.item(smooth=60).tube([(98 + r*math.cos(math.radians(d)), 66 + r*math.sin(math.radians(d)), 14) for d in range(-t, t + 1, t // 3)], 1.6, "blue.light", 5)
    z = 12; b = n.item(); b.box(146, 6, 94, 138, 0, z, "plastic", r=11, n=4, bevel=1.4); b.mark(rrect(150, 16, 86, 118, 4), z, "sky.light")
    d = m.node("state_display", (193, 41, z + .1)).item(same_as=b); d.mark(rrect(152, 19, 82, 44, 3), z + .1, "plastic.dark")      # what the phone heard is drawn on this piece by the browser
    for g in m.layout["grab"]:
        cap(m, g, z + .2, lambda x, y: rrect(x - 11, y - 10, 22, 20, 4, 2), "red" if g["control"] == "kS" else "blue", 3)
    m.pins_at(T + 5.4); m.extras["glow"] = {"on": SHINE}


PARTS = dict(keypad=keypad, remote=remote, lcd16=lcd16, neopixel=neopixel, matrix=matrix, stepper=stepper, bluetooth=bluetooth)
