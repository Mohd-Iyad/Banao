"""Sensor modules, motors, power and the relay. Modules lie face up with their pins turned down into the breadboard; the rest stand on the table."""
import math
from kit import bend, board, chip_resistor, disc, header, lamp, rrect, small_chip, trimmer
from small import lying

FACE = 13      # top of a sensor's circuit board above the breadboard
TABLE = 8      # top of a circuit board that stands on the table


def clear(t):
    """Pin names stand just behind the pin strip, and other words just beside tall things."""
    return (0, -1.6) if t["up"] else (2.6, 0)


def names(m):
    return [p["id"] for p in m.layout["pins"]]


def ldr(m, data):
    n = m.body; it = board(n, .75, 14, 48.5, 90, 4, FACE - 5, FACE, "green", holes=[(9, 38, 3.4)]); m.words(it, FACE, nudge=clear)
    for x in (21, 29):
        n.item().tube([(x, 22, FACE + 1.4), (x, 28, FACE + 1.4), (x, 29, FACE)], 1.3, "metal", 5)
    z = FACE + 9; d = n.item(smooth=50); d.lathe(25, 14, [(12.6, FACE + 1), (12.6, z-1), (11.8, z)], "tan", 24)
    for a in ((17.5, 8.1, 14.6, 1.8), (17.2, 12.7, 14.6, 1.8), (17.5, 17.3, 14, 1.8), (30.6, 8.6, 1.8, 5.4), (16.2, 13.2, 1.8, 5.4)):
        d.mark(rrect(*a), z, "#A8442F:2")
    trimmer(n, 21, 34, FACE); small_chip(n, 8, 60, 18, 11, FACE); chip_resistor(n, 37.5, 70, FACE); lamp(m, "on", 33, 57.6, 9, 5.4, FACE, "lamp_on")
    header(m, names(m), 10, 96, 115, FACE + 3); m.pins_at(0); m.extras["glow"] = {"sun": [25, 14, 25], "on": "#5BE38F"}


def ir(m, data):
    n = m.body; it = board(n, .75, 28, 58.5, 86, 4, FACE - 5, FACE, "navy", holes=[(30, 40, 3.6)]); m.words(it, FACE, nudge=clear)
    for x, c in ((18, "frost"), (42, "plastic")):
        z = FACE + 6; d = n.item(smooth=50)
        d.lathe(0, 0, [(10.6, 0), (10.6, 6.4), (9, 6.4), (9, 20.4)] + [(9*math.cos(math.radians(t)), 20.4 + 9*math.sin(math.radians(t))) for t in (30, 60, 84)], c, 18, base=True); lying(d, x, 31.4, z)
        for a in (-4, 4):
            n.item().tube(bend((x+a, 31, z), (x+a, 35, z), (x+a, 35, FACE - 1), 2, 2), 1.3, "metal", 5)
    trimmer(n, 8, 50, FACE); small_chip(n, 33, 54, 19, 12, FACE); chip_resistor(n, 42.5, 77.4, FACE); lamp(m, "on", 12, 74.6, 9, 5.4, FACE, "lamp_on")
    header(m, names(m), 20, 106, 125, FACE + 3); m.pins_at(0); m.extras["glow"] = {"on": "#5BE38F"}


def hcsr04(m, data):
    n = m.body; it = board(n, .75, .75, 188.5, 82, 5, FACE - 5, FACE, "board", holes=[(8.5, 8.5, 3.2), (181.5, 8.5, 3.2), (8.5, 74, 3.2), (181.5, 74, 3.2)]); m.words(it, FACE, nudge=clear)
    for x in (44, 146):
        z = FACE + 20; e = n.item(smooth=50); e.lathe(x, 41, [(32.5, FACE), (32.5, z-2), (30.5, z), (24.4, z), (23.5, z-3)], ["metal"]*4 + ["plastic"], 32)
        e.c[-1] = "plastic"
        for i in range(-3, 4):
            for j in range(-3, 4):
                if i*i + j*j <= 10:
                    e.mark(rrect(x + i*6 - 1.5, 39.5 + j*6, 3, 3), z - 3, "rim")
    n.item().box(82, 8, 26, 12, FACE, FACE + 11, "metal", r=5.9, n=4, bevel=1)
    header(m, names(m), 80, 76, 95, FACE + 3); m.pins_at(0)


def dht11(m, data):
    n = m.body; it = board(n, .75, .75, 58.5, 98, 4, FACE - 5, FACE, "board"); m.words(it, FACE, nudge=clear)
    z = FACE + 21; b = n.item(); b.box(7, 6, 46, 60, FACE, z, "sky", r=3.5, bevel=1.2)
    for r in range(5):
        for c in range(3):
            b.mark(rrect(12.4 + c*12.4, 14 + r*9, 10.4, 4.6, 1.4, 1), z, "#30466F:2")
    header(m, names(m), 20, 92, 110, FACE + 3); m.pins_at(0)


def cable(n, pts, end, col, z, ground=3):
    """Coloured wire lying on the table, with a bare metal end over the 2D pin."""
    n.item(smooth=60).tube([(x, y, h) for x, y, h in pts], 2.7, col, 8)
    (ax, ay), (bx, by) = end; n.item().tube([(ax, ay, ground), (bx, by, ground)], 1.4, "metal", 6)


def curve(*pts, n=5):
    """Smooth path through a cubic: four control points."""
    a, b, c, d = pts
    return [tuple((1-t)**3*p + 3*t*(1-t)**2*q + 3*t*t*(1-t)*r + t**3*s for p, q, r, s in zip(a, b, c, d)) for t in (i/n for i in range(n+1))]


def servo(m, data):
    n = m.body
    for y, c, z in ((40, "w.brown", 45), (50, "w.red", 50), (60, "w.orange", 55)):
        cable(n, [(28, y, 6), (38, y, 6)] + curve((40, y, 6), (47, y, 6), (47, z, 8), (54, z, 8), n=4) + [(72, z, 8)], ((18, y), (10, y)), c, 6, 6)
    p = n.item(); p.box(14, 34, 17, 32, 0, 12, "plastic", bevel=.8)
    for y in (40, 50, 60):
        p.mark(rrect(19, y-2.4, 8, 4.8), 12, "plastic.light")
    e = n.item(); e.box(55, 32, 124, 36, 28, 34, "navy", r=4, n=2)
    for x in (62.5, 171.5):
        e.mark(disc(x, 50, 3.6, 12), 34, "ink"); e.mark(disc(x, 50, 2.8, 12), 34.1, "bread.dark")
    top = 46; b = n.item(); b.box(70, 25, 94, 50, 0, top, "navy", r=3, n=2, bevel=1)
    n.item().lathe(106, 50, [(8.5, top), (8.5, top+5), (7.7, top+6)], "navy.light", 16); n.item().lathe(136, 50, [(20, top), (20, top+7), (19, top+8)], "navy.light", 28)
    z = top + 10; h = m.node("state_horn", (136, 50, z)); it = h.item()
    outline = [(136 + 9*math.cos(math.radians(t)), 50 + 9*math.sin(math.radians(t))) for t in range(0, 181, 30)] + [(136 + 4.6*math.cos(math.radians(t)), 10.4 + 4.6*math.sin(math.radians(t))) for t in range(180, 361, 45)]
    it.prism(outline, z, z + 6, "bread.light", bevel=.7)
    for y in (13, 20.5, 28):
        it.mark(disc(136, y, 1.5, 8), z + 6, "ink")
    s = h.item(); s.lathe(136, 50, [(5, z+6), (5, z+8.4)], "metal", 12)
    for a in ((133, 49.3, 6, 1.4), (135.3, 47, 1.4, 6)):
        s.mark(rrect(*a), z + 8.4, "ink")
    n.item().lathe(136, 50, [(4, top+8), (4, z)], "metal", 8)
    m.pins_at(7.4)


def motor(m, data):
    n = m.body
    cable(n, curve((47, 92, 14), (47, 112, 14), (40, 106, 3), (40, 121, 3)), ((40, 120), (40, 130)), "w.red", 3); cable(n, curve((73, 92, 14), (73, 112, 14), (80, 106, 3), (80, 121, 3)), ((80, 120), (80, 130)), "w.black", 3)
    top = 52; side = [(36 + 48*i/8, 54 - math.sqrt(40**2 - (24 - 6*i)**2)) for i in range(9)]
    can = n.item(smooth=50); can.prism(side + [(x, 108 - y) for x, y in side[::-1]], 0, top, "metal", bevel=1.6)
    for x, y in ((43.5, 30), (76.5, 78)):
        can.mark(disc(x, y, 2.6, 10), top, "plastic")
    n.item().box(41, 84, 38, 15, 6, 22, "plastic", bevel=.8); n.item().lathe(60, 54, [(17, top), (17, top+4), (16, top+5)], "metal.light", 24); n.item().lathe(60, 54, [(3, top+5), (3, top+10)], "metal", 8)
    z = top + 9; s = m.node("state_shaft", (60, 54, z))
    edge = [(52, 44), (49.2, 32), (50.6, 20), (55, 11), (60, 7.6), (66, 9), (70.4, 18), (70.4, 30), (67, 42)]
    for d in (0, 120, 240):      # three twisted blades
        c, w = math.cos(math.radians(d)), math.sin(math.radians(d)); it = s.item(smooth=60)
        spin = lambda x, y, h: (60 + (x-60)*c - (y-54)*w, 54 + (x-60)*w + (y-54)*c, z + 3 + (x-60)*.28 + h)
        it.skin([[spin(x, y, h) for x, y in [(60, 54)] + edge] for h in (0, 2.4)], "yellow"); it.face([spin(x, y, 2.4) for x, y in [(60, 54)] + edge], "yellow")
    s.item().lathe(60, 54, [(7, z), (7, z+9), (5.6, z+11)], "yellow.dark", 16); s.item().lathe(60, 54, [(2.6, z+11), (2.6, z+13)], "metal", 10)
    b = m.node("state_blur", (60, 54, z)).item(); b.lathe(60, 54, [(47, z+3), (47, z+5)], "yellow", 40)      # what a fast fan looks like
    for r in (41, 31, 21):
        b.mark(disc(60, 54, r, 32), z + 5 + (41-r)*.02, "yellow.light"); b.mark(disc(60, 54, r - 2.6, 32), z + 5.1 + (41-r)*.02, "yellow")
    b.box(56, 50, 8, 8, z+5, z+12, "yellow.dark", r=3.9, n=3)
    m.pins_at(4.4)


def battery9v(m, data):
    n = m.body; z = 50
    cable(n, curve((33, 32, 25), (33, 14, 25), (40, 30, 3), (40, 17, 3)), ((40, 18), (40, 10)), "w.red", 3); cable(n, curve((77, 32, 25), (77, 14, 25), (70, 30, 3), (70, 17, 3)), ((70, 18), (70, 10)), "w.black", 3)
    b = n.item(); b.box(3, 66, 104, 150, 0, z, "leaf", r=6, n=3, bevel=1.6); c = n.item(); c.box(3, 38, 104, 28, 0, z, "metal", r=5, n=3, bevel=1.6)
    n.item().box(15, 28, 80, 12, 8, 42, "plastic", bevel=1)
    for a in ((28.5, 54.4, 9, 2.2), (31.9, 51, 2.2, 9), (72.5, 54.4, 9, 2.2)):
        c.mark(rrect(*a), z, "ink")
    b.mark(rrect(19.2, 91.2, 73.6, 65.6, 6.6), z, "ink"); b.mark(rrect(20, 92, 72, 64, 6), z + .1, "cream"); m.words(b, z + .15)
    m.pins_at(4.4)


def supply(m, data):
    n = m.body; z = 44
    for x, c in ((140, "w.black"), (180, "w.red")):
        cable(n, curve((x, 108, z+8), (x, 134, z+16), (x, 138, 3), (x, 147, 3), n=8), ((x, 146), (x, 160)), c, 3)
    it = n.item(); it.box(3, 4, 214, 126, 0, z, "bread", r=8, bevel=1.6); m.words(it, z, lambda t: t["s"] not in "VA")
    d = n.item(); d.box(12, 14, 116, 70, z, z + 3, "plastic", r=5, bevel=.8)
    g = m.node("state_display", (24, 24, z + 3)).item(same_as=d); g.mark(rrect(16, 18, 108, 62, 3), z + 3, "socket"); m.words(g, z + 3.1, lambda t: t["s"] in "VA")
    for x in (152, 192):
        n.item().lathe(x, 30, [(14, z), (14, z+4)], "navy.dark", 24); k = n.item(); k.lathe(x, 30, [(10.5, z+4), (10.5, z+15), (9.6, z+16)], "navy", 20); k.mark(disc(x + 4.5, 34, 2.2, 10), z + 16, "navy.dark")
    lamp(m, "limiting", 145, 68, 14, 8, z, "yellow.dark"); lamp(m, "output", 92, 100, 14, 8, z, "lamp_on")
    s = n.item(); s.box(16, 94, 30, 20, z, z + 6, "metal", r=5, bevel=1)
    for a, b_ in ((-60, 240),):
        pts = [(31 + 5.2*math.cos(math.radians(a + (b_-a)*i/8)), 104.4 + 5.2*math.sin(math.radians(a + (b_-a)*i/8))) for i in range(9)]; inner = [(31 + (x-31)*.68, 104.4 + (y-104.4)*.68) for x, y in pts]
        for i in range(8):
            s.mark([pts[i], pts[i+1], inner[i+1], inner[i]], z + 6, "ink")
    s.mark(rrect(30.1, 98, 1.8, 6), z + 6.05, "ink")
    for x, c in ((140, "plastic.light"), (180, "red")):
        n.item().lathe(x, 108, [(10.5, z), (10.5, z+4)], "metal", 20); t = n.item(); t.lathe(x, 108, [(7.5, z+4), (7.5, z+13)], c, 16); t.mark(disc(x, 108, 3.4, 10), z + 13, "socket")
    for a in ((119, 107, 7, 2), (195, 107, 7, 2), (197.5, 104.5, 2, 7)):
        it.mark(rrect(*a), z, "ink")
    m.pins_at(4.4); m.extras["glow"] = {"limiting": "#FFC53D", "output": "#5BE38F"}


def relay(m, data):
    n = m.body; T = TABLE; it = board(n, 18, 4, 156, 102, 5, T - 5, T, "navy", holes=[(26, 13, 3), (26, 95, 3), (141, 13, 3), (141, 95, 3)]); m.words(it, T, lambda t: t["s"] != "Relay", lambda t: (1.4 if t["anchor"] == "end" else 0, 0))
    h = n.item(); h.box(22, 35, 8, 30, T, T + 9, "plastic", bevel=.8)
    for y in (40, 50, 60):
        n.item().tube([(23, y, T+4), (10, y, T+4)], 1.5, "metal", 5)
    b = n.item(); z = T + 22; b.box(150, 18, 28, 64, 2, z, "sky", r=3, n=2, bevel=1)
    for y in (30, 50, 70):
        n.item().tube([(176, y, T+4), (190, y, T+4)], 1.5, "metal", 5)
        b.mark(disc(164, y, 7, 16), z, "ink"); b.mark(disc(164, y, 5.9, 16), z + .1, "metal"); b.mark([(160, y-2.9), (161, y-4), (168, y+2.9), (167, y+4)], z + .2, "ink")
    z = T + 27; r = n.item(); r.box(54, 14, 72, 72, T, z, "blue", r=4, bevel=1.2); m.words(r, z, lambda t: t["s"] == "Relay")
    r.mark(rrect(61.2, 35.2, 57.6, 41.6, 3.8), z, "ink"); r.mark(rrect(62, 36, 56, 40, 3), z + .1, "cream")
    for a in ((104, 43, 9, 2), (104, 67, 9, 2), (67, 55, 8, 2)):
        r.mark(rrect(*a), z + .2, "ink")
    for x, y, q in ((104, 44, 3), (104, 68, 3), (74, 56, 3.4)):
        n.item().lathe(x, y, [(q, z + .2), (q, z + 3)], "metal", 10)
    m.node("state_arm", (74, 56, z + 3)).item().box(72.6, 54.4, 30, 3.2, z + 1.2, z + 4, "yellow")
    lamp(m, "on", 60, 92, 10, 6, T, "lamp_on"); m.pins_at(T + 5.4); m.extras["glow"] = {"on": "#5BE38F"}


PARTS = dict(ldr=ldr, ir=ir, hcsr04=hcsr04, dht11=dht11, servo=servo, motor=motor, battery9v=battery9v, supply=supply, relay=relay)
