"""The word generator: a flat board with nine lights above its pins and a small screen for the step."""
from kit import board, lamp, rrect
from modules import TABLE, names


def wordgen(m, data):
    n, T = m.body, TABLE; it = board(n, 4, 4, 132, 70, 5, T - 5, T, "navy"); m.words(it, T)
    n.item().box(15, 68, 110, 8, T, T + 9, "plastic", bevel=.8)
    for i in range(len(names(m))):
        x = 20 + i*10; n.item().tube([(x, 74, T + 4), (x, 90, T + 4)], 1.5, "metal", 5)
    n.item().box(103, 8, 30, 23, T, T + 4, "plastic", r=3, bevel=.6)
    d = m.node("state_display", (118, 19.5, T + 4)).item(); d.mark(rrect(104.5, 9.5, 27, 20, 2), T + 4.05, "socket")      # the browser draws the step on this piece
    for i in range(8):
        lamp(m, f"d{7 - i}", 36.5 + i*10, 38, 7, 7, T, "navy.dark")
    lamp(m, "clk", 116.5, 38, 7, 7, T, "navy.dark")
    m.pins_at(T + 5.4); m.extras["glow"] = {**{f"d{i}": "#5BE38F" for i in range(8)}, "clk": "#FFC53D"}


PARTS = dict(wordgen=wordgen)
