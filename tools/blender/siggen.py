"""The signal generator: a box like the power supply, with four knobs and a screen that shows the wave."""
import math
from kit import disc, lamp, rrect
from modules import cable, curve


def siggen(m, data):
    n = m.body; z = 44
    for x, c in ((140, "w.black"), (180, "w.red")):
        cable(n, curve((x, 130, z+8), (x, 156, z+16), (x, 160, 3), (x, 167, 3), n=8), ((x, 166), (x, 180)), c, 3)
    it = n.item(); it.box(3, 4, 214, 148, 0, z, "bread", r=8, bevel=1.6); m.words(it, z, lambda t: t["s"] != "Hz")
    d = n.item(); d.box(12, 14, 116, 92, z, z + 3, "plastic", r=5, bevel=.8)
    g = m.node("state_display", (24, 24, z + 3)).item(same_as=d); g.mark(rrect(16, 18, 108, 84, 3), z + 3, "socket"); m.words(g, z + 3.1, lambda t: t["s"] == "Hz")
    for x in (152, 192):
        for y in (28, 74):
            n.item().lathe(x, y, [(14, z), (14, z+4)], "navy.dark", 20); k = n.item(); k.lathe(x, y, [(10.5, z+4), (10.5, z+15), (9.6, z+16)], "navy", 16); k.mark(disc(x + 4.5, y + 4, 2.2, 8), z + 16, "navy.dark")
    lamp(m, "output", 52, 115, 12, 7, z, "lamp_on"); lamp(m, "cut", 52, 130, 12, 7, z, "yellow.dark")
    s = n.item(); s.box(16, 116, 30, 20, z, z + 6, "metal", r=5, bevel=1)
    arc = [math.radians(-60 + 300*i/8) for i in range(9)]; ring = lambda r: [(31 + r*math.cos(t), 126.4 + r*math.sin(t)) for t in arc]; pts, inner = ring(5.2), ring(5.2*.68)
    for i in range(8):
        s.mark([pts[i], pts[i+1], inner[i+1], inner[i]], z + 6, "ink")
    s.mark(rrect(30.1, 120, 1.8, 6), z + 6.05, "ink")
    for x, c in ((140, "plastic.light"), (180, "red")):
        n.item().lathe(x, 130, [(10.5, z), (10.5, z+4)], "metal", 20); t = n.item(); t.lathe(x, 130, [(7.5, z+4), (7.5, z+13)], c, 16); t.mark(disc(x, 130, 3.4, 10), z + 13, "socket")
    for a in ((121, 129, 6, 2), (194, 129, 6, 2), (196, 127, 2, 6)):
        it.mark(rrect(*a), z, "ink")
    m.pins_at(4.4); m.extras["glow"] = {"cut": "#FFC53D", "output": "#5BE38F"}


PARTS = dict(siggen=siggen)
