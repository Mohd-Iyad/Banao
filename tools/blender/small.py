"""Small parts that plug into the breadboard. They lie on their legs exactly as the 2D drawings show them. z = 0 is the top of the breadboard."""
import math
from mathutils import Matrix
from kit import arc, disc, leg, rrect, text


def lying(it, x, y, z, since=0):
    """Turns a shape made upright around 0,0 so that its top points away from the legs."""
    return it.move(Matrix(((1, 0, 0, x), (0, 0, -1, y), (0, 1, 0, z), (0, 0, 0, 1))), since)


def pin(m, i):
    x, y = m.pin(i); return x*10, y*10


AXIS = 17      # height of the middle of an LED


def lens(m, flat):
    s = m.node("state_lens", (25, 25, AXIS)); it = s.item(smooth=50)
    it.lathe(0, 0, [(13.5, 0), (13.5, 6), (12.8, 7), (11, 7), (11, 21)] + [(11*math.cos(math.radians(t)), 21 + 11*math.sin(math.radians(t))) for t in (18, 36, 54, 72, 86)], "lens", 20, base=True)
    lying(it, 25, 43, AXIS)
    if flat:      # the rim is cut on the short leg's side
        for v in it.v:
            v.x = min(v.x, 35)


def led(m, data):
    ax, ay = pin(m, "A"); kx, ky = pin(m, "K")
    leg(m.body, [(ax, 43), (ax, 47.5), (14.5, 51.5), (14.5, 55.5), (ax, 60)], ax, ay, AXIS - 4, seg=5)
    leg(m.body, [(kx, 43)], kx, ky, AXIS - 4, seg=5)
    lens(m, True)
    m.pins_at(0); m.extras["glow"] = {"lens": [25, 24, 24]}


def rgbled(m, data):
    for i, path in (("R", [(17.5, 43), (17.5, 46), (10, 52)]), ("K", [(22, 43), (22, 45.5), (17, 48.5), (17, 53.5), (20, 56.5)]), ("G", [(28, 43), (28, 47), (30, 51)]), ("B", [(32.5, 43), (32.5, 46), (40, 52)])):
        leg(m.body, path, *pin(m, i), AXIS - 4, seg=4)
    lens(m, False)
    d = m.body.item()
    for x, c in ((20.6, "red"), (25, "leaf"), (29.4, "blue")):
        z = AXIS + math.sqrt(121 - (abs(x-25) - 1)**2) + .3
        d.face([(a, b, z) for a, b in disc(x, 30, 2.1, 10)], c)
    m.pins_at(0); m.extras["glow"] = {"lens": [25, 24, 24]}


def on_lead(m, width, z):
    """The browser puts the body in the middle of its lead and draws the lead itself, so it reaches any two holes."""
    (x0, y), (x1, _) = (pin(m, p["id"]) for p in m.layout["pins"])
    m.pins_at(0); m.extras["stretch"] = {"width": width, "middle": [(x0+x1)/2, y, z]}
    return (x0+x1)/2, y, z


def along(it, c, prof, col, seg=16, squash=1):
    return it.tube([(c[0]+x, c[1], c[2]) for x, _ in prof], [r for _, r in prof], col, seg, squash=squash)


def resistor(m, data):
    c = on_lead(m, 31, 10.5); it = m.body.item(smooth=50)
    along(it, c, [(-15, 3), (-14.4, 6), (-12.5, 7.6), (-8, 7.7), (-5.4, 6.4), (5.4, 6.4), (8, 7.7), (12.5, 7.6), (14.4, 6), (15, 3)], "tan", 18)
    for i, (x, w, r) in enumerate(((-11, 3.6, 7.85), (-4.6, 3.4, 6.55), (1, 3.4, 6.55), (8.4, 3.6, 7.85))):
        b = m.node("state_band%d" % (i+1), c).item(same_as=it, smooth=50); b.tube([(c[0]+x, c[1], c[2]), (c[0]+x+w, c[1], c[2])], r, "ink", 18, start=False, end=False)
        for v, col in zip(range(len(b.c)), b.c):
            b.c[v] = "#1B1B1F"


def diode(m, data):
    c = on_lead(m, 23, 8.5); it = m.body.item(smooth=50); x, y, z = c
    along(it, c, [(-11, 5.2), (-10.2, 6), (10.2, 6), (11, 5.2)], "plastic", 18)
    b = m.body.item(same_as=it, smooth=50); b.tube([(x+5, y, z), (x+9, y, z)], 6.12, "metal", 18, start=False, end=False)
    for pts in ([(-6.5, -2.6), (-1.5, 0), (-6.5, 2.6)], rrect(-1.3, -2.8, 1.4, 5.6)):
        it.mark([(x+a, y+q) for a, q in pts], z + 5.95, "cream")


def zener(m, data):
    c = on_lead(m, 23, 8.5); it = m.body.item(smooth=50); x, y, z = c
    along(it, c, [(-11, 5.2), (-10.2, 6), (10.2, 6), (11, 5.2)], "ceramic", 18)
    b = m.body.item(same_as=it, smooth=50); b.tube([(x+5, y, z), (x+9, y, z)], 6.12, "plastic", 18, start=False, end=False)
    for pts in ([(-6.5, -2.6), (-1.5, 0), (-6.5, 2.6)], [(-2.9, -4), (-.6, -3.2), (-.6, 2.6), (1.7, 3.4), (1.7, 4.6), (-1.9, 3.4), (-1.9, -2.4), (-2.9, -2.8)][::-1]):
        it.mark([(x+a, y+q) for a, q in pts], z + 5.95, "cream")


def capacitor(m, data):
    x, y, z = on_lead(m, 14, 9); it = m.body.item(smooth=60)
    ring = lambda t: [(x + 8*math.cos(t)*math.cos(a*math.pi/10), y + 12.5*math.cos(t)*math.sin(a*math.pi/10), z + 6.5*math.sin(t)) for a in range(20)]
    it.skin([ring(math.radians(t)) for t in (-60, -30, 0, 30, 55, 78)], "ceramic"); it.face(ring(math.radians(78)), "ceramic")


def coil(m, data):
    c = on_lead(m, 33, 9.5); x, y, z = c
    along(m.body.item(smooth=50), c, [(-16, 4.2), (-15, 5), (15, 5), (16, 4.2)], "plastic", 12)
    turns, k = 6, 10
    pts = [(x - 13.4 + 26.8*i/(turns*k), y + 6.4*math.cos(2*math.pi*i/k), z + 6.4*math.sin(2*math.pi*i/k)) for i in range(turns*k + 1)]
    m.body.item(smooth=70).tube(pts, 1.6, "copper", 4)


def ecap(m, data):
    px, py = pin(m, "+"); nx, ny = pin(m, "-"); z = 14.5; n = m.body
    leg(n, [(px, 42), (px, 43.5), (6, 46), (6, 50), (px, 52.5)], px, py, z - 3, seg=5); leg(n, [(nx, 42)], nx, ny, z - 3, seg=5)
    it = n.item(smooth=50); seg = 24
    it.lathe(0, 0, [(11.6, 0), (12.5, 1), (12.5, 34)], "navy", seg, base=True)
    for i in range(seg):      # the pale stripe on the - side
        if 27 < 360/seg*(i+.5) < 63:
            it.c[seg + i] = "frost"
    it.lathe(0, 0, [(12.5, 34), (12.5, 39), (11.4, 40)], "metal", seg)
    lying(it, 15, 42, z)
    a = math.radians(45); u, w = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
    for y in (11, 21, 31):
        it.face([(15 + 12.6*u[0] + w[0]*q, y + t, z + 12.6*u[1] + w[1]*q) for q, t in ((-2, -.8), (2, -.8), (2, .8), (-2, .8))][::-1], "ink")
    m.pins_at(0)


def button(m, data):
    n = m.body
    for p in m.layout["pins"]:
        x, y = p["at"][0]*10, p["at"][1]*10; leg(n, [(x, 16 if y < 25 else 34)], x, y, 5, 1.6, 4)
    it = n.item(); it.box(6, 13, 28, 24, 1, 13, "plastic", r=2.5, n=2, bevel=.6)
    t = n.item(); t.box(8.2, 15, 23.6, 20, 13, 14.4, "metal", r=1.6, n=1)
    for x, y in ((10.8, 17.6), (29.2, 17.6), (10.8, 32), (29.2, 32)):
        t.mark(disc(x, y, 1.3, 8), 14.4, "plastic.light")
    t.mark(disc(20, 24.4, 8.6, 20), 14.4, "ink")
    m.node("state_cap", (20, 24, 14.4)).item(smooth=50).lathe(20, 24, [(7.6, 14.5), (7.6, 22.5), (6.6, 23.5)], "yellow", 20)
    m.pins_at(0)


def potentiometer(m, data):
    n, cx, cy, z = m.body, 40, 35, 23
    t = n.item(); t.box(13, 48, 54, 22, 6, 11.5, "copper.light", r=3, n=2)
    for i in ("GND", "SIG", "VCC"):
        x, y = pin(m, i); leg(n, [(x, 61)], x, y, 12.6, 1.6, 5); n.item().lathe(x, 64.2, [(2.3, 11.5), (2.3, 14.4)], "metal", 8)
    it = n.item(); it.lathe(cx, cy, [(33, 0), (33, z-1.4), (31.8, z)], "metal", 36)
    way = lambda d, r, s: (cx + r*math.sin(math.radians(d)) + s*math.cos(math.radians(d)), cy - r*math.cos(math.radians(d)) + s*math.sin(math.radians(d)))
    bar = lambda d, r0, r1, w: [way(d, r0, -w), way(d, r0, w), way(d, r1, w), way(d, r1, -w)]
    lo, hi = m.layout["grab"][0]["turn"]
    for i in range(11):
        it.mark(bar(lo + i*(hi-lo)/10, 26.6 if i % 5 else 25.6, 29.8, .75), z, "ink")
    k = m.node("state_knob", (cx, cy, z)); top = z + 25; it = k.item(); it.lathe(cx, cy, [(22.5, z+.1), (22.5, top-1.2), (21.6, top)], "board.dark", 32)
    for i in range(12):
        it.mark(bar(i*30 + 15, 18.2, 21.2, .9), top, "board.light")
    it.mark(disc(cx, cy, 16.6, 28), top, "ink"); it.mark(disc(cx, cy, 15.6, 28), top + .1, "board")
    it.mark(rrect(cx-2.7, cy-21.4, 5.4, 16.4, 2.6, 2), top + .2, "ink"); it.mark(rrect(cx-2, cy-20.8, 4, 15, 2, 2), top + .3, "cream")
    m.pins_at(0)


def three_legs(m, y0, z):
    for p in m.layout["pins"]:
        x, y = p["at"][0]*10, p["at"][1]*10; leg(m.body, [(x, y0)], x, y, z, 1.5, 4)


def to92(m, data):
    three_legs(m, 36, 13); it = m.body.item(smooth=50)
    it.prism(arc(11, 11, 8, 180, 270, 4) + arc(29, 11, 8, 270, 360, 4) + [(37, 37), (3, 37)], 3, 24, "plastic", bevel=1)
    m.words(it, 24); m.pins_at(0)


def to220(m, data):
    three_legs(m, 58, 9); n = m.body
    t = n.item(); t.box(2, 2, 36, 40, 3, 8, "metal", bevel=.6); t.mark(disc(20, 13.5, 6, 16), 8, "ink"); t.mark(disc(20, 13.5, 5, 16), 8.1, "bread.dark")
    it = n.item(); it.box(1, 23, 38, 36, 3, 21, "plastic", bevel=1)
    m.words(it, 21, lambda t: not t["s"].startswith("for "))
    kinds = [t for t in m.layout["texts"] if t["s"].startswith("for ")]      # only a MOSFET comes in two kinds
    for kind, s in (("logic", "for 5 V"), ("standard", "for 10 V")) if kinds else ():
        at = kinds[0]; text(m.node("state_" + kind, (20, 42, 21)).item(same_as=it), s, at["x"], at["y"], 21, at["size"], at["fill"] + ":2")
    m.pins_at(0)


def dip(m, data):
    """A chip with two rows of legs, as long as it has legs"""
    n = m.body; long = 5*len(m.layout["pins"]) + 4
    for p in m.layout["pins"]:
        x, y = p["at"][0]*10, p["at"][1]*10; leg(n, [(x, 16 if y < 25 else 34)], x, y, 8, 1.6, 4)
    it = n.item(); it.box(3, 13, long, 24, 3, 17, "plastic", bevel=1.1)
    it.mark([(4.2, 21)] + [(4.2 + 4*math.cos(math.radians(t)), 25 + 4*math.sin(math.radians(t))) for t in range(-75, 90, 30)] + [(4.2, 29)], 17, "socket")
    it.mark(disc(10, 31, 1.7, 8), 17, "cream"); m.words(it, 17); m.pins_at(0)


def buzzer(m, data):
    n = m.body; z = 34
    for i, x in (("+", 14), ("-", 36)):
        px, py = pin(m, i); leg(n, [(x, 44), (px, 50)], px, py, 5, 1.5, 5)
    it = n.item(); it.lathe(25, 25, [(23.5, 1), (23.5, z-1.6), (21.9, z)], "plastic", 32)
    it.mark(disc(25, 25, 17.6, 28), z, "plastic.light"); it.mark(disc(25, 25, 16.2, 28), z + .1, "plastic")
    it.mark(disc(25, 25, 6, 16), z + .2, "ink"); it.mark(disc(25, 25, 4.8, 16), z + .3, "metal.dark"); it.mark(disc(25, 25, 2.6, 12), z + .4, "ink")
    for a in ((10.4, 32.6, 7, 1.8), (13, 30, 1.8, 7), (32.8, 32.6, 6, 1.8)):
        it.mark(rrect(*a), z + .2, "cream")
    s = m.node("state_sound", (25, 25, 20))
    for side in (0, 180):
        for r in (29, 37):
            s.item().tube([(25 + r*math.cos(math.radians(side+t)), 25 + r*math.sin(math.radians(side+t)), 20) for t in range(-32, 33, 16)], 1.3, "yellow.dark", 4)
    m.pins_at(0)


PARTS = dict(led=led, rgbled=rgbled, resistor=resistor, diode=diode, capacitor=capacitor, inductor=coil, ecap=ecap, button=button, potentiometer=potentiometer,
             npn=to92, pnp=to92, nmos=to220, pmos=to220, opamp=dip, buzzer=buzzer,
             zener=zener, reg7805=to220, lm317=to220, **{t: dip for t in ("timer555", "hc08", "hc32", "hc04", "hc00", "hc86")})
