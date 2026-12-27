"""The ESP boards, displays, the slide switch, the newer sensors and the motor driver. Every position comes from src/parts, through layout.json."""
import math, re
from kit import board, chip, chip_resistor, disc, header, lamp, logo, rrect, small_chip, trimmer
from modules import FACE, TABLE, clear, names
from small import three_legs, to92

GREEN_LIGHT = "#5BE38F"


def esp(m, data):
    e, n, T = data["esp"][m.type], m.body, TABLE
    count, own_light = len(e["pins"][0]), m.type in ("esp32s3", "esp32c3")
    b = e["board"]; pcb = board(n, b["x"], b["y"], b["w"], b["h"], b["r"], T - 5, T, "navy", holes=[(x, y, 4) for x, y in e["mountHoles"]])
    on_can = lambda t: t["x"] > e["can"]["x"] and 45 < t["y"] < 80
    # Pin names stay out of the shadow of the tall pins
    m.words(pcb, T, lambda t: not on_can(t), lambda t: (0, -5.5 if t["up"] and t["y"] > 60 else 0))
    g = e["logo"]; logo(pcb, data["logo"], g["x"], g["y"], T, 8.6, "cream")
    s = e["usb"]; z = T + 11; it = n.item(); it.box(s["x"] + .75, s["y"], s["w"], s["h"], T, z, "metal", bevel=.8)
    y, h, x = s["y"], s["h"], s["x"] + .5; it.face([(x, y+3, z-2.4), (x, y+h-3, z-2.4), (x, y+h-3, T+4), (x, y+h-5.5, T+2), (x, y+5.5, T+2), (x, y+3, T+4)], "socket")
    for q in e["buttons"]:
        n.item().box(q["x"], q["y"], q["w"], q["h"], T, T + 6, "metal", bevel=.6); n.item().lathe(q["x"] + q["w"]/2, q["y"] + q["h"]/2, [(3.2, T+6), (3.2, T+9), (2.6, T+9.6)], "plastic", 12)
    r = e["regulator"]; n.item().box(r["x"]+3, r["y"]-3, 12, r["h"]+6, T, T + 2, "metal"); n.item().box(r["x"], r["y"], r["w"], r["h"], T + .5, T + 7, "plastic", bevel=.6)
    c = e["usbChip"]; x, y = c["x"], c["y"]; chip(n, x, y, c["w"], c["h"], T, T + 5, [(x-2, y+2.5+i*3.6, c["w"]+4, 1.8) for i in range(5)], (x+4, y+c["h"]-4, 1.1))
    a = e["antenna"]; it = n.item(); it.box(a["x"], a["y"], a["w"]-1, a["h"], T, T + 2.4, "plastic.dark"); z = T + 2.4; x, y = a["x"] + 7, a["y"]
    for i in range(5):
        it.mark(rrect(x + i*8 - 1.2, y + 6.8, 2.4, 40.4 if i == 0 else 32.4), z, "yellow.dark")
    for i in range(4):
        it.mark(rrect(x + i*8 + 1.2, y + (6.8 if i % 2 == 0 else 36.8), 5.6, 2.4), z, "yellow.dark")
    q = e["can"]; z = T + 9; it = n.item(); it.box(q["x"], q["y"], q["w"], q["h"], T, z, "metal", r=2, n=2, bevel=1); m.words(it, z, on_can)
    for y in (e["top"], e["bottom"]):
        it = n.item(); it.box(e["first"] - 4.6, y - 4, count*10 - .8, 8, T, T + 4.5, "plastic", bevel=.6); g = n.item()
        for i in range(count):
            g.box(e["first"] + i*10 - 1.6, y - 1.6, 3.2, 3.2, T + 4.5, T + 11, "yellow")
    for k, l in e["lights"].items():
        lamp(m, k, l["x"], l["y"], l["w"], l["h"], T, "lamp_on" if k == "ON" else "cream" if own_light else "sky.dark")
    m.pins_at(T + 11); m.extras["glow"] = {"ON": GREEN_LIGHT, "L": "#FFFFFF" if own_light else "#4F8DFF"}


def side_pins(m, ids, y0, T):
    n = m.body; n.item().box(22, y0 - 5, 8, len(ids)*10, T, T + 9, "plastic", bevel=.8)
    for i in range(len(ids)):
        n.item().tube([(23, y0 + i*10, T+4), (10, y0 + i*10, T+4)], 1.5, "metal", 5)


def glass(m, x, y):
    """The two-line screen in its black frame. x, y: moved this far from where it is on the lcd1602."""
    T = TABLE; z = T + 24; f = m.body.item(); f.box(x + 58, y + 20, 238, 100, T, z, "plastic", r=3, n=2, bevel=1.6)
    s = m.node("state_screen", (x + 177, y + 70, z)).item(); s.mark(rrect(x + 66, y + 40, 222, 60, 3.6), z, "socket"); s.mark(rrect(x + 68, y + 42, 218, 56, 2), z + .1, "#264A9C:2")
    d = m.node("state_display", (x + 177, y + 70, z + .2)).item(same_as=s)      # letters are drawn on this piece by the browser
    d.mark(rrect(x + 69, y + 43, .5, .5), z + .1, "#264A9C:2")


def lcd1602(m, data):
    n, T = m.body, TABLE; it = board(n, 18, 4, 288, 132, 5, T - 5, T, "green", holes=[(27, 13, 4), (297, 13, 4), (27, 127, 4), (297, 127, 4)]); m.words(it, T)
    side_pins(m, names(m), 50, T); glass(m, 0, 0)
    m.pins_at(T + 5.4)


def oled(m, data):
    n, T = m.body, TABLE; it = board(n, 1, 18, 148, 116, 5, T - 5, T, "blue", holes=[(10, 28, 3), (140, 28, 3), (10, 126.5, 3), (140, 126.5, 3)]); m.words(it, T)
    n.item().box(55, 21, 40, 8, T, T + 9, "plastic", bevel=.8)
    for i in range(4):
        n.item().tube([(60 + i*10, 23, T + 4), (60 + i*10, 10, T + 4)], 1.5, "metal", 5)
    z = T + 8; f = n.item(); f.box(5, 54, 140, 76, T, z, "plastic", r=2, n=2, bevel=1)
    d = m.node("state_display", (75, 92, z)).item(same_as=f); d.mark(rrect(9.5, 58.5, 131, 67, 1), z, "socket")      # dots are drawn on this piece by the browser
    m.pins_at(T + 5.4)


def sevenseg(m, data):
    n = m.body
    for p in m.layout["pins"]:
        x, y = p["at"][0]*10, p["at"][1]*10; it = n.item(); it.box(x - 1.4, y - 1.4, 2.8, 2.8, -6, 3, "metal")
        it.box(x - 1.4, y - 1.4 if y < 40 else 60, 2.8, 11.4, 3, 5, "metal")
    z = 26; b = n.item(); b.box(2, 14, 56, 52, 2, z, "plastic", r=2, n=1, bevel=1); s = m.node("state_display", (30, 40, z)).item(same_as=b)
    for d in data["bars"].values():
        x, y, way, size = re.match(r"M(\S+) ([\d.]+)([hv])([\d.]+)", d).groups(); x, y, size, r = float(x), float(y), float(size), 2.2
        s.mark(rrect(x - r, y - r, (size if way == "h" else 0) + 2*r, (size if way == "v" else 0) + 2*r, 1.6, 1), z, "#4A5168:2")
    m.pins_at(0)


def switch(m, data):
    three_legs(m, 29, 7); n = m.body; it = n.item(); it.box(2, 9, 36, 22, 2, 15, "metal", r=1.8, n=1, bevel=.8); it.mark(rrect(6.5, 14, 27, 10.6, 1.4, 1), 15, "socket")
    k = m.node("state_knob", (13.5, 19.3, 15)); a = k.item(); a.box(8.6, 14.8, 9.8, 9, 15.2, 25, "yellow", r=1, n=1, bevel=.8)
    for x in (11.4, 15):
        a.mark(rrect(x - .6, 16.4, 1.2, 5.8), 25, "yellow.dark")
    m.pins_at(0)


def pir(m, data):
    n = m.body; it = board(n, .75, .75, 98.5, 106, 5, FACE - 5, FACE, "green", holes=[(8, 97, 3.2), (92, 97, 3.2)]); m.words(it, FACE, nudge=clear)
    chip_resistor(n, 16, 82, FACE); chip_resistor(n, 84, 82, FACE); n.item().box(15, 4, 70, 70, FACE, FACE + 12, "frost.dark", r=6, bevel=1)
    d = n.item(smooth=20); r = 33.5; d.lathe(50, 39, [(r, FACE + 12)] + [(r*math.cos(math.radians(t)), FACE + 12 + r*math.sin(math.radians(t))) for t in (22, 44, 66, 88)], "frost", 12)
    w = m.node("state_move", (50, 39, FACE + 20))      # curved lines that say: something moves here
    for side in (-1, 1):
        for q in (46, 55):
            w.item(smooth=60).tube([(50 + side*q*math.cos(math.radians(a)), 39 + q*math.sin(math.radians(a)), FACE + 20) for a in range(-28, 29, 14)], 1.5, "yellow.dark", 5)
    header(m, names(m), 40, 99, 120, FACE + 3); m.pins_at(0)


def soil(m, data):
    n = m.body; e = m.node("state_soil", (30, 42, 0)).item(smooth=60)
    ring = lambda k, z: [(30 + (28 + 2.4*math.sin(3*a + 1))*k*math.cos(a), 42 + (34 + 3*math.cos(4*a))*k*math.sin(a), z) for a in (2*math.pi*i/24 for i in range(24))]
    e.skin([ring(1, 0), ring(1.02, 5), ring(.9, 11)], "copper.dark"); e.face(ring(.9, 11), "copper.dark")
    d = m.node("state_wet", (30, 42, 11))
    for x, y in ((11, 28), (49, 38), (11, 46), (49, 50), (16, 14), (42, 14)):
        d.item(smooth=60).lathe(x, y, [(3, 10.6), (2.4, 12.4), (1, 13.2)], "blue.light", 10)
    poly = [(16, 128), (16, 40)] + [(30 - 14*math.cos(math.radians(t)), 40 - 22*math.sin(math.radians(t))) for t in range(20, 180, 20)] + [(44, 40), (44, 128)]
    it = n.item(); it.prism(poly, FACE - 5, FACE, "edge", "plastic"); m.words(it, FACE, nudge=clear)
    it.mark([(20, 74), (20, 42)] + [(30 - 10*math.cos(math.radians(t)), 42 - 16*math.sin(math.radians(t))) for t in range(30, 180, 30)] + [(40, 42), (40, 74)], FACE, "plastic.light"); it.mark(rrect(16.5, 81.2, 27, 1.6), FACE, "metal.light")
    small_chip(n, 21, 90, 18, 10, FACE); header(m, names(m), 20, 126, 145, FACE + 3); m.pins_at(0)


def gas(m, data):
    n = m.body; it = board(n, .75, 10, 68.5, 109, 4, FACE - 5, FACE, "navy"); m.words(it, FACE, nudge=clear)
    n.item(smooth=50).lathe(35, 33, [(29, FACE), (29, FACE + 10), (28, FACE + 11)], "ceramic", 28)
    z = FACE + 28; c = n.item(smooth=50); c.lathe(35, 33, [(22, FACE + 11), (22, z - 3), (19.4, z)], "metal", 24)
    for i in range(-2, 3):
        h = math.sqrt(18**2 - (i*6)**2); c.mark(rrect(35 + i*6 - .7, 33 - h, 1.4, 2*h), z, "metal.dark"); c.mark(rrect(35 - h, 33 + i*6 - .7, 2*h, 1.4), z + .05, "metal.dark")
    p = m.node("state_gas", (35, 33, z))      # a few puffs of smoke
    for x, y, h, r in ((28, 36, 12, 7), (41, 30, 20, 8.5), (32, 27, 32, 6)):
        p.item(smooth=60).lathe(x, y, [(r*math.cos(math.radians(t)), z + h + r*math.sin(math.radians(t))) for t in (-80, -40, 0, 40, 80)], "frost.dark", 10, base=True)
    trimmer(n, 9, 66, FACE); chip_resistor(n, 56, 74.7, FACE); lamp(m, "on", 38, 72, 9, 5.4, FACE, "lamp_on")
    header(m, names(m), 20, 111, 130, FACE + 3); m.pins_at(0); m.extras["glow"] = {"on": GREEN_LIGHT}


def l298n(m, data):
    n, T = m.body, TABLE; it = board(n, 14, 4, 172, 172, 5, T - 5, T, "board", holes=[(23, 13, 4), (177, 13, 4), (177, 167, 4)])
    m.words(it, T, lambda t: t["s"] != "Motor driver", lambda t: (0, -3) if t["up"] else (0, -14 if t["y"] == 142 else 0))
    for b, screws, ends in (((18, 68, 24, 44), ((30, 80), (30, 100)), ((10, 80), (10, 100))), ((158, 68, 24, 44), ((170, 80), (170, 100)), ((190, 80), (190, 100))), ((19, 146, 62, 24), ((30, 157), (50, 157), (70, 157)), ((30, 190), (50, 190), (70, 190)))):
        s = n.item(); z = T + 22; s.box(*b, T, z, "sky", r=2, n=2, bevel=1)
        for (x, y), (ex, ey) in zip(screws, ends):
            s.mark(disc(x, y, 6.8, 14), z, "ink"); s.mark(disc(x, y, 5.8, 14), z + .1, "metal"); s.mark([(x-3.8, y-1.8), (x-2.6, y-3.2), (x+3.8, y+1.8), (x+2.6, y+3.2)], z + .2, "ink")
            start = (x, 168) if ey == 190 else (b[0] + 2 if ex < x else b[0] + b[2] - 2, y); n.item().tube([(*start, T + 4), (ex, ey, T + 4)], 1.5, "metal", 5)
    n.item().box(62, 10, 76, 46, T, T + 12, "plastic", bevel=.8)
    for i in range(6):
        n.item().box(67 + i*11.6, 12, 4, 42, T + 12, T + 52, "plastic", bevel=.6)
    lg = n.item()
    for i in range(7):
        lg.box(77.5 + i*7, 82, 3, 9, T, T + 4, "metal")
    c = n.item(); c.box(72, 60, 56, 23, T, T + 18, "plastic", bevel=1); m.words(c, T + 18, lambda t: t["s"] == "Motor driver")
    for x, r, h in ((82, 13, 22), (110, 9, 16)):
        q = n.item(smooth=50); q.lathe(x, 111, [(r, T), (r, T + h - 1.4), (r - 1.4, T + h)], "metal", 20)
        q.mark([(x + (r-1.6)*math.cos(math.radians(t)), 111 + (r-1.6)*math.sin(math.radians(t))) for t in range(27, 160, 14)], T + h, "plastic")
    lamp(m, "on", 132, 122, 10, 6, T, "lamp_on"); it = n.item(); it.box(95, 168, 60, 8, T, T + 6, "plastic", bevel=.8)
    for i in range(6):
        n.item().tube([(100 + i*10, 175, T + 4), (100 + i*10, 190, T + 4)], 1.5, "metal", 4)
    m.pins_at(T + 5.4); m.extras["glow"] = {"on": GREEN_LIGHT}


PARTS = dict(esp32=esp, esp8266=esp, esp32s3=esp, esp32c3=esp, lcd1602=lcd1602, oled=oled, sevenseg=sevenseg, switch=switch, pir=pir, soil=soil, gas=gas, lm35=to92, l298n=l298n)
