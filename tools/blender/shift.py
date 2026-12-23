"""The shift register chip, and the module with a card for files."""
from kit import board, chip_resistor, rrect, small_chip
from modules import TABLE, names
from more import side_pins
from small import dip


def sdcard(m, data):
    n, T = m.body, TABLE; paper = ("Files on the card", "Last lines saved")
    it = board(n, 18, 24, 92, 102, 5, T - 5, T, "blue", holes=[(27, 33, 3.2), (27, 117, 3.2), (101, 33, 3.2), (101, 117, 3.2)]); m.words(it, T, lambda t: t["s"] not in paper + ("Card",)); side_pins(m, names(m), 50, T)
    small_chip(n, 56, 34, 16, 10, T); chip_resistor(n, 88, 39, T); chip_resistor(n, 66, 116, T)
    z = T + 7; s = n.item(); s.box(60, 54, 44, 44, T, z, "metal", bevel=.8); m.words(s, z, lambda t: t["s"] == "Card")
    c = m.node("state_card", (95, 76, T + 2)).item(); c.box(74, 61, 42, 30, T + 1.5, T + 4.5, "plastic", r=2.5, bevel=.4); c.mark(rrect(110, 63, 3, 26, 1), T + 4.5, "plastic.light")
    p = n.item(); p.box(133, 4, 142, 141, 0, 2, "bread.light", r=3, bevel=.4); p.mark(rrect(133.8, 4.8, 140.4, 16, 2.4), 2, "sky"); p.mark(rrect(139, 84, 130, 1.2, .5), 2, "metal.dark")
    m.words(p, 2, lambda t: t["s"] in paper)
    d = m.node("state_display", (204, 80, 2.1)).item(same_as=p)      # the names and lines are drawn on this piece by the browser
    d.mark(rrect(136, 22, 136, 61, 1), 2.05, "bread.light"); d.mark(rrect(136, 96, 136, 47, 1), 2.05, "bread.light")
    m.pins_at(T + 5.4)


PARTS = dict(hc595=dip, sdcard=sdcard)
