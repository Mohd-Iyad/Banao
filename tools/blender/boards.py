"""The Uno-compatible board and the breadboard. Every position comes from src/parts, through layout.json."""
import math
from kit import MM, board, chip, chip_resistor, disc, lamp, logo, rrect

TOP = 1.6 * MM            # board thickness
DECK = 8.5 * MM           # top of the breadboard


def cylinder_x(it, x0, x1, y, z, r, col, seg=20, end=True):
    return it.tube([(x0, y, z), (x1, y, z)], r, col, seg, start=x0 < x1, end=end)


def socket_box(node, b, z1, wall, cavity, opening):
    """A socket that is open on the left, like the USB and power sockets."""
    it = node.item(); it.box(b["x"], b["y"], b["w"], b["h"], TOP, z1, wall, bevel=.8)
    it.face([(b["x"] - LIFT_X, y, z) for y, z in opening], cavity)
    return it


LIFT_X = .2


SOCKETS = TOP + 1.9 * MM     # top of the socket strips


def left_side(m, u):
    """What the Uno and the Mega share: sockets for USB and power, Reset, regulator, USB chip and crystal."""
    n = m.body
    s = u["usb"]; y, h, zt = s["y"], s["h"], TOP + 22
    socket_box(n, dict(s, x=.75), zt, "metal", "socket", [(y+5, TOP+4), (y+5, zt-9), (y+11, zt-4), (y+h-11, zt-4), (y+h-5, zt-9), (y+h-5, TOP+4)][::-1])
    s = u["power"]; zt = TOP + 33
    it = socket_box(n, dict(s, x=.75, w=35), zt, "plastic", "socket", [(s["y"]+19 + 12*math.cos(a*math.pi/8), TOP+17 + 12*math.sin(a*math.pi/8)) for a in range(16)])
    it.box(35, s["y"], 1.4, s["h"], TOP, zt, "plastic")
    cylinder_x(n.item(), 36, 50.7, s["y"] + 19, TOP + 15, 15, "plastic")
    n.item().tube([(.9, s["y"]+19, TOP+17), (.3, s["y"]+19, TOP+17)], 3, "metal", 10, start=False)

    r = u["reset"]
    n.item().box(r["x"], r["y"], r["w"], r["h"], TOP, TOP + 11, "metal", bevel=.8)
    m.node("state_reset", (25.5, 17.6, TOP + 11)).item().lathe(25.5, 17.6, [(5.4, TOP+11), (5.4, TOP+17), (4.6, TOP+18)], "red", 16)

    g = u["regulator"]; x, y = g["x"], g["y"]
    n.item().box(x+2, y, 26, 7, TOP, TOP + 2.6, "metal")
    n.item().box(x, y+6, g["w"], 17, TOP, TOP + 9, "plastic", bevel=.7)
    lg = n.item()
    for a in (63, 71, 79):
        lg.box(a, 112, 4, 7, TOP, TOP + 2, "metal")
    for x, y in u["capacitors"]:
        it = n.item(); it.box(x-12.5, y-12.5, 25, 25, TOP, TOP + 4, "plastic", r=3, n=1)
        it = n.item(); it.lathe(x, y, [(10.6, TOP+4), (10.6, TOP+16.6), (9.4, TOP+18)], "metal", 20)
        it.mark([(x + 9*math.cos(math.radians(t)), y + 9*math.sin(math.radians(t))) for t in range(27, 160, 14)], TOP + 18, "plastic")

    c = u["usbChip"]; x, y, w, h = c["x"] + .5, c["y"], c["w"], c["h"]
    legs = [(x + 1.4 + i*4.6, y-2.5, 2, h+5) for i in range(4)] + [(x-2.5, y + 1.6 + i*4.8, w+5, 2) for i in range(5)]
    chip(n, x, y, w, h, TOP, TOP + 6, legs, (79.5, 66, 1.2))
    c = u["crystal"]; it = n.item()
    it.box(c["x"], c["y"], c["w"], c["h"], TOP, TOP + 2, "metal", r=6.4, n=4); it.box(c["x"]+1.6, c["y"]+1.6, c["w"]-3.2, c["h"]-3.2, TOP + 2, TOP + 10.6, "metal", r=4.8, n=4, bevel=.7)


def strips(m, u):
    """Small parts, the pins for a programmer, the lights and the socket strips."""
    n = m.body
    for x, y in u["smallParts"]:
        chip_resistor(n, x, y, TOP)
    p = u["progHeader"]; n.item().box(p["x"], p["y"], p["w"], p["h"], TOP, TOP + 7, "plastic", bevel=.7)
    pins = n.item()
    for r in range(3):
        for c in range(2):
            pins.box(234.6 + c*10, 83.8 + r*10, 3.6, 3.6, TOP + 7, TOP + 16, "yellow.dark")
    for k, l in u["lights"].items():
        lamp(m, k, l["x"], l["y"], l["w"], l["h"], TOP, "lamp_on" if k == "ON" else "lamp")

    z = SOCKETS
    for s in u["sockets"]:
        (x, y), k = s["at"], len(s["pins"]); it = n.item()
        it.box(x-5.6, y-5.6, k*10 + 1.2, 11.2, TOP, z, "plastic", bevel=.5)
        for i in range(k):
            it.mark(rrect(x + i*10 - 2.9, y - 2.9, 5.8, 5.8), z, "rim"); it.mark(rrect(x + i*10 - 1.9, y - 1.9, 3.8, 3.8), z + .08, "socket")
    m.extras["glow"] = {k: "#5BE38F" if k == "ON" else "#FFC53D" for k in u["lights"]}


def uno(m, data):
    u, n = data["uno"], m.body
    b = u["board"]
    pcb = board(n, b["x"], b["y"], b["w"], b["h"], b["r"], 0, TOP, "board", holes=[(x, y, 5) for x, y in u["mountHoles"]])
    m.words(pcb, TOP, nudge=lambda t: (0, -2.6 if t["up"] and t["y"] > 100 else -4 if t["s"] == "Reset" else 0))
    for i in u["pwm"]:      # the little ~ under the pins that can dim
        x = m.pin(i)[0] * 10
        for a, y0, c, y1 in ((-3, 30.4, -1.2, 29), (-1.2, 29, 1.2, 30.2), (1.2, 30.2, 3, 28.8)):
            pcb.mark([(x+a, y0 - .6), (x+c, y1 - .6), (x+c, y1 + .6), (x+a, y0 + .6)], TOP, "cream")
    g = u["logo"]; logo(pcb, data["logo"], g["x"], g["y"], TOP, 15.2, "cream")

    left_side(m, u)

    c = u["mainChip"]; x, y, w = c["x"], c["y"], c["w"]; z = TOP + 13
    lg = n.item()
    for i in range(14):
        for far in (0, 1):
            a, yy = x + 5.4 + i*8.4, y + far*(c["h"] - 4.4)
            lg.box(a, yy, 3.2, 4.4, TOP, TOP + 7, "metal")
    it = n.item(); it.box(x, y+4, w, 30, TOP + 2.4, z, "plastic", bevel=1.2)
    it.mark([(x+1.2, y+14)] + [(x + 1.2 + 5*math.cos(math.radians(t)), y + 19 + 5*math.sin(math.radians(t))) for t in range(-75, 90, 30)] + [(x+1.2, y+24)], z, "socket")
    it.mark(disc(134, 143.6, 1.6, 8), z, "metal.dark")

    strips(m, u)
    m.pins_at(SOCKETS)


def breadboard(m, data):
    n, W, H = m.body, m.layout["size"][0]*10, 230
    it = n.item()
    for y0, y1, corners in ((.75, 110, (1, 1, 0, 0)), (120, H - .75, (0, 0, 1, 1))):      # two decks with the middle gap between them
        poly, x0, x1, r = [], .75, W - .75, 7
        for (cx, cy, a), on in zip(((x0+r, y0+r, 180), (x1-r, y0+r, 270), (x1-r, y1-r, 0), (x0+r, y1-r, 90)), corners):
            poly += [(cx + r*math.cos(math.radians(a+t)), cy + r*math.sin(math.radians(a+t))) for t in (0, 30, 60, 90)] if on else [(x0 if cx < W/2 else x1, y0 if cy < (y0+y1)/2 else y1)]
        it.prism(poly, 0, DECK, "bread", bevel=.8)
    it.box(.75, 109, W - 1.5, 12, 0, DECK - 8, "bread", "bread.dark")
    for p in m.layout["pins"]:
        x, y = p["at"][0]*10, p["at"][1]*10
        it.mark(rrect(x-2.3, y-2.3, 4.6, 4.6), DECK, "hole")
    for y, c in ((11.2, "plus"), (37.4, "minus"), (191.2, "minus"), (217.2, "plus")):
        it.mark(rrect(16, y, W - 32, 1.6), DECK, c)
    for y in (43.2, 186.6):
        it.mark(rrect(1.5, y, W-3, 1), DECK, "bread.dark")
    for x in (9, W-9):
        for y, c in ((20, "plus"), (30, "minus"), (200, "minus"), (210, "plus")):
            it.mark(rrect(x-2.6, y-.8, 5.2, 1.6), DECK, c)
            if c == "plus":
                it.mark(rrect(x-.8, y-2.6, 1.6, 5.2), DECK + .04, c)
    m.words(it, DECK)
    if len(m.layout["pins"]) > 500:      # so many names would double the file: the viewer takes the places from the part
        m.extras["deck"] = DECK
    else:
        m.pins_at(DECK)


PARTS = dict(uno=uno, breadboard=breadboard, breadboard63=breadboard)
