"""The joystick, the display with four digits, the clock module, the card reader with its two cards and the tilt sensor."""
import math
from kit import board, chip_resistor, disc, header, lamp, rrect, small_chip
from modules import FACE, TABLE, clear, names
from more import side_pins

SHINE = "#FF8A75"


def joystick(m, data):
    n, T = m.body, TABLE; it = board(n, 18, 6, 126, 108, 5, T - 5, T, "navy", holes=[(136, 14, 3.2), (136, 106, 3.2), (54, 14, 3.2), (54, 106, 3.2)]); m.words(it, T); side_pins(m, names(m), 40, T)
    n.item().box(58, 26, 68, 68, T, T + 22, "metal", r=4, n=2, bevel=1.4); n.item(smooth=50).lathe(92, 60, [(30, T + 22), (29, T + 26), (16, T + 32)], "plastic.dark", 28)
    s = m.node("state_stick", (92, 60, T + 30)); s.item(smooth=50).lathe(92, 60, [(7, T + 28), (7, T + 44)], "plastic", 14)
    k = s.item(smooth=50); k.lathe(92, 60, [(16, T + 42), (21, T + 45), (21, T + 49), (18, T + 52), (13.5, T + 51)], ["plastic", "plastic", "plastic.light", "plastic.light"], 28)
    m.pins_at(T + 5.4)


def fourdigit(m, data):
    n, T = m.body, TABLE; it = board(n, 18, 4, 188, 92, 5, T - 5, T, "blue"); m.words(it, T); side_pins(m, names(m), 40, T)
    z = T + 18; b = n.item(); b.box(56, 17, 144, 64, T, z, "plastic", r=2, n=2, bevel=1); d = m.node("state_display", (128, 49, z)).item(same_as=b); r = 2.3
    for x in (69, 96, 135, 162):
        for a, c, w, h in ((x + 2.5, 32, 11, 0), (x + 2.5, 49, 11, 0), (x + 2.5, 66, 11, 0), (x, 34.5, 0, 12), (x + 16, 34.5, 0, 12), (x, 51.5, 0, 12), (x + 16, 51.5, 0, 12)):
            d.mark(rrect(a - r, c - r, w + 2*r, h + 2*r, 1.6, 1), z, "#4A5168:2")
    for y in (42, 56):
        d.mark(disc(123.5, y, r, 10), z, "#4A5168:2")
    m.pins_at(T + 5.4)


def rtc(m, data):
    n, T = m.body, TABLE; it = board(n, 18, 6, 166, 118, 5, T - 5, T, "board", holes=[(176, 14, 3.4), (176, 116, 3.4)]); m.words(it, T, lambda t: t["s"] != "Battery"); side_pins(m, names(m), 40, T)
    small_chip(n, 58, 42, 26, 40, T); chip_resistor(n, 70, 100, T); lamp(m, "on", 50, 16, 9, 5.4, T, "red.dark")
    n.item(smooth=50).lathe(131, 65, [(39, T), (39, T + 7), (38, T + 8)], "plastic", 32); z = T + 13; c = n.item(smooth=50); c.lathe(131, 65, [(33, T + 8), (33, z - 1), (32, z)], "metal", 32); m.words(c, z, lambda t: t["s"] == "Battery")
    for a in ((124, 57, 14, 2.2), (129.9, 51, 2.2, 14)):
        c.mark(rrect(*a), z, "ink")
    n.item().box(92, 59, 12, 12, T + 7, z + 1.5, "metal.light", bevel=.6); m.pins_at(T + 5.4); m.extras["glow"] = {"on": SHINE}


def rfid(m, data):
    n, T = m.body, TABLE; it = board(n, 18, 6, 138, 138, 5, T - 5, T, "blue", holes=[(146, 16, 3.4), (146, 134, 3.4), (54, 16, 3.4), (54, 134, 3.4)]); m.words(it, T, lambda t: t["s"] not in ("Card", "Tag")); side_pins(m, names(m), 40, T)
    for i in (0, 5, 10):      # the aerial: thin lines round the chip
        x, y, w, h = 64 + i, 34 + i, 80 - 2*i, 82 - 2*i
        for a in ((x, y, w, 1.8), (x, y + h, w, 1.8), (x, y, 1.8, h), (x + w, y, 1.8, h + 1.8)):
            it.mark(rrect(*a), T, "blue.light")
    small_chip(n, 93, 66, 22, 18, T); lamp(m, "on", 98, 12, 9, 5.4, T, "red.dark"); z = 4
    c = m.node("state_card", (239, 38, 0)).item(); c.box(187, 6, 104, 64, 0, z, "bread.light", r=6, bevel=.6); m.words(c, z, lambda t: t["s"] == "Card")
    for r, w in ((16, 40), (9, 46)):      # radio waves
        for a in range(-w, w, 20):
            p = lambda q, t: (220 - q*math.cos(math.radians(t)), 38 + q*math.sin(math.radians(t))); c.mark([p(r, a), p(r, a + 20), p(r + 3, a + 20), p(r + 3, a)], z, "blue")
    g = m.node("state_tag", (239, 112, 0)); t = g.item(smooth=50); t.lathe(233, 112, [(25, 0), (25, 6), (23, 8)], "blue", 28); m.words(t, 8, lambda q: q["s"] == "Tag")
    ring = g.item(smooth=60); ring.tube([(265 + 7*math.cos(math.radians(a)), 112 + 7*math.sin(math.radians(a)), 5) for a in range(0, 361, 30)], 1.7, "metal", 6, start=False, end=False)
    m.pins_at(T + 5.4); m.extras["glow"] = {"on": SHINE}


def tilt(m, data):
    n = m.body; it = board(n, .75, .75, 88.5, 73, 4, FACE - 5, FACE, "green", holes=[(8, 8, 3), (82, 8, 3)]); m.words(it, FACE, nudge=clear)
    small_chip(n, 35, 23, 20, 18, FACE)
    for x, y in ((18, 26), (72, 26), (72, 36)):
        chip_resistor(n, x, y, FACE)
    z = FACE + 12; a = m.node("state_arrow", (45, 32, z)).item(); a.prism([(39, 27.5), (61, 27.5), (61, 19), (81, 32), (61, 45), (61, 36.5), (39, 36.5)], z, z + 4, "yellow", bevel=.6)
    header(m, names(m), 10, 66, 85, FACE + 3); m.pins_at(0)


PARTS = dict(joystick=joystick, fourdigit=fourdigit, rtc=rtc, rfid=rfid, tilt=tilt)
