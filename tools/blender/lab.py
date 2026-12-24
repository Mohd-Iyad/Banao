"""The Digital lab: chip bodies and a small board that several parts share, the eight switches and the bar of ten lights.
A shared model has no pins of its own. `deck` is the height where wires plug in, and the viewer takes the places from the part."""
from kit import board, header, lamp, rrect
from modules import FACE, clear, names
from small import dip


def share(m, z):
    m.pins.clear(); m.extras["deck"] = z


def chip(m, data):
    dip(m, data); share(m, 0)
    x1 = 5*len(m.layout["pins"]) + 4      # the browser writes the name of the chip on this piece
    m.node("state_display", (x1/2 + 5, 25, 17)).item().mark(rrect(13, 15, x1 - 12, 20), 17.05, "plastic")


def slider(m, name, x, y, w, h):
    a = m.node(name, (x + w/2, y + h/2, FACE + 1)).item(); a.box(x, y, w, h, FACE + 1.2, FACE + 10, "yellow", r=1, n=1, bevel=.8)
    a.mark(rrect(x + 1.4, y + h/2 - .8, w - 2.8, 1.6), FACE + 10, "yellow.dark")


def board3(m, data):
    """`knob` and `slot` belong to the switch, `display` to the clock. The browser hides what the part does not have."""
    n = m.body; it = board(n, .75, .75, 58.5, 59, 4, FACE - 5, FACE, "blue"); m.words(it, FACE, nudge=clear)
    m.node("state_slot", (22, 13.5, FACE)).item().box(8, 7, 28, 13, FACE, FACE + 1.2, "plastic", r=2, n=2)
    slider(m, "state_knob", 9.5, 8.2, 12, 10.6)
    m.node("state_display", (22.5, 13, FACE + 2)).item().box(5, 4, 35, 18, FACE, FACE + 2, "navy.dark", r=2, n=2)
    lamp(m, "on", 44, 10.8, 9, 5.4, FACE, "lamp_on"); header(m, names(m), 20, 50, 70, FACE + 3); share(m, 0)


def switches8(m, data):
    n = m.body; it = board(n, .75, .75, 108.5, 69, 4, FACE - 5, FACE, "blue"); m.words(it, FACE, nudge=clear)
    # Sixteen pieces would make the file three times as large, so the browser draws the levers and the lights on this one
    b = n.item(); b.box(23, 2.6, 84, 33, FACE, FACE + 5, "plastic", r=2, n=2, bevel=.8); d = m.node("state_display", (65, 19, FACE + 5)).item(same_as=b)
    for i in range(8):
        d.mark(rrect(96 - 10*i, 12, 8, 22, 1.4, 1), FACE + 5, "socket")
    header(m, names(m), 10, 60, 80, FACE + 3); m.pins_at(0)


def ledbar(m, data):
    n = m.body; z = 24
    for p in m.layout["pins"]:
        x, y = p["at"][0]*10, p["at"][1]*10; it = n.item(); it.box(x - 1, y - 1, 2, 2, -6, 3, "metal")
        it.box(x - 1, y - 1 if y < 25 else 35, 2, 6, 2, 3.4, "metal")
    b = n.item(); b.prism([(3, 12), (107, 12), (107, 38), (7, 38), (3, 34)], 2, z, "plastic", bevel=1)
    s = m.node("state_display", (55, 25, z)).item(same_as=b)
    for i in range(10):
        s.mark(rrect(7 + i*10, 16, 6, 18, .8, 1), z, "#4A5168:2")
    m.pins_at(0)


PARTS = dict(dip14=chip, dip16=chip, board3=board3, switches8=switches8, ledbar=ledbar)
