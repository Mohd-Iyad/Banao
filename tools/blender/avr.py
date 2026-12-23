"""The Nano-compatible and the Mega-compatible board. Every position comes from src/parts/avr-layout.ts, through layout.json."""
from boards import SOCKETS, TOP, left_side, strips
from kit import DEEP, board, chip, disc, lamp, logo, rrect

FLOOR = 11      # the Nano stands this high: the black strips of its legs fill the space below it


def waves(it, m, ids, dy, z):
    """The little ~ at the pins that can dim"""
    for i in ids:
        x = m.pin(i)[0] * 10
        for a, y0, c, y1 in ((-3, 30.4, -1.2, 29), (-1.2, 29, 1.2, 30.2), (1.2, 30.2, 3, 28.8)):
            it.mark([(x+a, y0 + dy - .6), (x+c, y1 + dy - .6), (x+c, y1 + dy + .6), (x+a, y0 + dy + .6)], z, "cream")


def square_chip(n, c, z0, z1, count, first, step, wide, out):
    """A flat chip with legs on all four sides"""
    x, y, w, h = c["x"], c["y"], c["w"], c["h"]; at = [first + i*step for i in range(count)]
    chip(n, x, y, w, h, z0, z1, [(x + d, y - out, wide, h + 2*out) for d in at] + [(x - out, y + d, w + 2*out, wide) for d in at], (x + w*.18, y + h*.82, w*.05))


def nano(m, data):
    u, n = data["nano"], m.body; z = FLOOR + 5; b = u["board"]
    pcb = board(n, b["x"], b["y"], b["w"], b["h"], b["r"], FLOOR, z, "board", holes=[(x, y, 2.4) for x, y in u["mountHoles"]])
    m.words(pcb, z); waves(pcb, m, u["pwm"], -3.8, z)
    g = u["logo"]; logo(pcb, data["logo"], g["x"], g["y"], z, 10, "cream")
    for row in u["rows"]:
        (x, y), k = row["at"], len(row["pins"]); n.item().box(x - 5, y - 4, k*10, 8, 1, FLOOR, "plastic")
        legs = n.item()
        for i in range(k):
            legs.box(x + i*10 - 1.3, y - 1.3, 2.6, 2.6, DEEP, 1, "metal"); legs.box(x + i*10 - 1.3, y - 1.3, 2.6, 2.6, z, z + 4, "metal")
            pcb.mark(disc(x + i*10, y, 3.9, 10), z, "metal")
    s = u["usb"]; x, y, h, top = s["x"] + .5, s["y"], s["h"], z + 12; it = n.item(); it.box(s["x"] + .75, y, s["w"], h, z, top, "metal", bevel=.9)
    it.face([(x, y+3, top-2.4), (x, y+h-3, top-2.4), (x, y+h-3, z+5), (x, y+h-6, z+2.4), (x, y+6, z+2.4), (x, y+3, z+5)], "socket")
    square_chip(n, u["mainChip"], z, z + 5, 5, 2.2, 3.4, 2, 2)
    q = u["reset"]; n.item().box(q["x"], q["y"], q["w"], q["h"], z, z + 7, "metal", bevel=.7); n.item().lathe(q["x"] + q["w"]/2, q["y"] + q["h"]/2, [(4.4, z+7), (4.4, z+11), (3.8, z+11.8)], "red", 14)
    for k, l in u["lights"].items():
        lamp(m, k, l["x"], l["y"], l["w"], l["h"], z, "lamp_on" if k == "ON" else "lamp")
    m.pins_at(z + 4); m.extras["glow"] = {k: "#5BE38F" if k == "ON" else "#FFC53D" for k in u["lights"]}


def mega(m, data):
    u, n = data["mega"], m.body; b = u["board"]
    pcb = board(n, b["x"], b["y"], b["w"], b["h"], b["r"], 0, TOP, "board", holes=[(x, y, 5) for x, y in u["mountHoles"]])
    end = u["end"]; ex, ey = end["at"]; rows = len(end["pins"]) // 2
    m.words(pcb, TOP, nudge=lambda t: (0, -2.6 if t["up"] and t["y"] > 100 else -4 if t["s"] == "Reset" else 0))
    waves(pcb, m, [i for i in u["pwm"] if int(i) < 20], 0, TOP)
    g = u["logo"]; logo(pcb, data["logo"], g["x"], g["y"], TOP, 15.2, "cream")
    left_side(m, u); strips(m, u); square_chip(n, u["mainChip"], TOP, TOP + 6, 9, 3.4, 4.6, 2.4, 3)
    it = n.item(); it.box(ex - 5.6, ey - 5.6, 21.2, rows*10 + 1.2, TOP, SOCKETS, "plastic", bevel=.5)
    for i in range(rows*2):
        x, y = ex + i % 2 * 10, ey + i // 2 * 10; it.mark(rrect(x - 2.9, y - 2.9, 5.8, 5.8), SOCKETS, "rim"); it.mark(rrect(x - 1.9, y - 1.9, 3.8, 3.8), SOCKETS + .08, "socket")
    m.pins_at(SOCKETS)


PARTS = dict(nano=nano, mega=mega)
