"""Small modelling kit for the Banao parts.

Everything is in the units of the 2D drawings: 10 to a breadboard hole (2.54 mm), x to the right, y towards
the viewer, z up from the table (or from the top of the breadboard, for parts with legs). Angles go the way
they do in the drawing: 0 is right, 90 is towards the viewer.
Colours are the drawings' own colours. A face carries a colour name, and an item number: the browser draws
an ink line wherever two items meet.
"""
import base64, json, math, re, struct, sys, zlib
import bpy
from mathutils import Matrix, Vector

LIT, DARK, FLAT, GLOSS = 0, 1, 2, 3      # how the browser shades a colour: three tones, three tones of dark plastic, always bright, or shiny
MM = 1 / .254
LIFT = .14                     # print sits this far above its surface

COLORS = {}


def load_palette(p):
    for k in ("BOARD", "GREEN", "NAVY", "PLASTIC", "METAL", "BREAD", "RED", "YELLOW", "FROST", "SKY", "TAN", "CERAMIC", "COPPER", "LEAF", "BLUE"):
        for tone, suffix in zip(p[k], ("", ".light", ".dark")):
            COLORS[k.lower() + suffix] = (tone, DARK if k in ("PLASTIC", "NAVY") else LIT)
    for k, v in p["WIRE"].items():
        COLORS["w." + k] = (v, DARK if k == "black" else LIT)
    COLORS.update(ink=(p["INK"], FLAT), cream=(p["CREAM"], FLAT), soft=(p["SOFT"], FLAT), hole=(p["HOLE"], FLAT), socket=(p["SOCKET"], FLAT),
                  rim=(p["SOCKET_RIM"], FLAT), edge=(p["BOARD_EDGE"], LIT), plus=(p["PLUS"], FLAT), minus=(p["MINUS"], FLAT),
                  lens=("#D2402F", GLOSS), lamp=("#C9A25A", LIT), lamp_on=("#7FA08F", LIT), terminal=("#C99A5B", LIT))


def color(name):
    """A palette name, or #RRGGBB with an optional kind: '#FFFFFF', '#FFFFFF:2'."""
    if name[0] == "#":
        return name[:7], int(name[8:] or 0)
    return COLORS[name]


def arc(cx, cy, r, a0, a1, n=6):
    return [(cx + r*math.cos(math.radians(a0 + (a1-a0)*i/n)), cy + r*math.sin(math.radians(a0 + (a1-a0)*i/n))) for i in range(n + 1)]


def disc(cx, cy, r, n=24):
    return arc(cx, cy, r, 0, 360 - 360/n, n - 1)


def rrect(x, y, w, h, r=0, n=3):
    """Same numbers as rect() in the drawings: top left corner, width, height, corner radius."""
    if r <= 0:
        return [(x, y), (x+w, y), (x+w, y+h), (x, y+h)]
    return arc(x+w-r, y+r, r, -90, 0, n) + arc(x+w-r, y+h-r, r, 0, 90, n) + arc(x+r, y+h-r, r, 90, 180, n) + arc(x+r, y+r, r, 180, 270, n)


class Item:
    """One solid thing. Its own faces blend smoothly up to `smooth` degrees."""
    def __init__(s, number, smooth):
        s.number, s.smooth, s.v, s.f, s.c = number, smooth, [], [], []

    def face(s, pts, col):
        n = len(s.v)
        s.v += [Vector(p) for p in pts]; s.f.append(list(range(n, n + len(pts)))); s.c.append(col)
        return s

    def skin(s, rings, cols):
        n0, k = len(s.v), len(rings[0])
        for r in rings:
            s.v += [Vector(p) for p in r]
        for a in range(len(rings) - 1):
            for b in range(k):
                c = (b + 1) % k
                s.f.append([n0 + a*k + b, n0 + a*k + c, n0 + (a+1)*k + c, n0 + (a+1)*k + b]); s.c.append(cols if isinstance(cols, str) else cols[a])
        return s

    def prism(s, poly, z0, z1, side, top=None, inset=0, bevel=0):
        """Walls and a top. inset leans the walls in, bevel cuts the top edge. No underside: nobody can see it."""
        xs, ys = [p[0] for p in poly], [p[1] for p in poly]
        cx, cy, w, h = (min(xs)+max(xs))/2, (min(ys)+max(ys))/2, max(xs)-min(xs), max(ys)-min(ys)
        def ring(z, d):
            return [(cx + (x-cx)*(1 - 2*d/w), cy + (y-cy)*(1 - 2*d/h), z) for x, y in poly]
        rings = [ring(z0, 0), ring(z1 - bevel, inset)] + ([ring(z1, inset + bevel)] if bevel else [])
        s.skin(rings, side)
        if top != "open":
            s.face(rings[-1], top or side)
        return s

    def box(s, x, y, w, h, z0, z1, side, top=None, r=0, n=3, inset=0, bevel=0):
        return s.prism(rrect(x, y, w, h, r, n), z0, z1, side, top, inset, bevel)

    def lathe(s, cx, cy, prof, cols, seg=24, base=False):
        """prof: (radius, z) from the bottom up. base closes the bottom, for shapes that lie down."""
        rings = [[(cx + r*math.cos(2*math.pi*i/seg), cy + r*math.sin(2*math.pi*i/seg), z) for i in range(seg)] for r, z in prof]
        s.skin(rings, cols)
        if prof[-1][0] > .02:
            s.face(rings[-1], cols if isinstance(cols, str) else cols[-1])
        if base:
            s.face(rings[0][::-1], cols if isinstance(cols, str) else cols[0])
        return s

    def tube(s, pts, rad, cols, seg=8, start=True, end=True, squash=1):
        """Swept tube; rad is a number or one radius per point. squash flattens it from above."""
        pts = [Vector(p) for p in pts]; n = len(pts)
        rad = rad if isinstance(rad, (list, tuple)) else [rad] * n
        tang = [(pts[min(i+1, n-1)] - pts[max(i-1, 0)]).normalized() for i in range(n)]
        up = Vector((0, 0, 1))
        u = (up - tang[0]*up.dot(tang[0])) if abs(tang[0].z) < .95 else Vector((1, 0, 0))
        rings = []
        for i in range(n):
            u = (u - tang[i]*u.dot(tang[i])).normalized(); v = tang[i].cross(u)
            ring = [rad[i]*(math.cos(2*math.pi*(j+.5)/seg)*u + math.sin(2*math.pi*(j+.5)/seg)*v) for j in range(seg)]
            rings.append([pts[i] + Vector((p.x, p.y, p.z*squash)) for p in ring])
        s.skin(rings, cols)
        first, last = (cols, cols) if isinstance(cols, str) else (cols[0], cols[-1])
        if start:
            s.face(rings[0][::-1], first)
        if end:
            s.face(rings[-1], last)
        return s

    def mark(s, pts, z, col):
        """Flat print on a surface at height z."""
        if sum(a[0]*b[1] - b[0]*a[1] for a, b in zip(pts, pts[1:] + pts[:1])) < 0:
            pts = pts[::-1]
        return s.face([(x, y, z + LIFT) for x, y in pts], col)

    def move(s, m, since=0):
        for i in range(since, len(s.v)):
            s.v[i] = m @ s.v[i]
        return s

    def triangles(s):
        """-> [(three points, three normals, colour)] with smooth normals across edges flatter than `smooth`."""
        from mathutils.geometry import tessellate_polygon
        keys = [tuple(round(c, 3) for c in p) for p in s.v]
        tris, at = [], {}
        for f, col in zip(s.f, s.c):
            f = [i for k, i in enumerate(f) if keys[i] != keys[f[k-1]]]
            if len(f) < 3:
                continue
            for t in ([f] if len(f) == 3 else [[f[i] for i in q] for q in tessellate_polygon([[s.v[i] for i in f]])]):
                a, b, c = (s.v[i] for i in t); n = (b-a).cross(c-a)
                if n.length < 1e-6:
                    continue
                want = newell([s.v[i] for i in f])
                if n.dot(want) < 0:
                    t = t[::-1]; n = -n
                tris.append((t, n, col))
                for i in t:
                    at.setdefault(keys[i], []).append(n)
        limit = math.cos(math.radians(s.smooth)); out = []
        for t, n, col in tris:
            d = n.normalized()
            out.append(([s.v[i] for i in t], [sum((q for q in at[keys[i]] if q.normalized().dot(d) > limit), Vector()).normalized() for i in t], col))
        return out


def newell(pts):
    n = Vector()
    for i, a in enumerate(pts):
        b = pts[i-1]; n += b.cross(a)
    return n


class Node:
    """A named piece of a part. Pieces called state_... can move or glow, around their pivot."""
    def __init__(s, model, name, pivot):
        s.model, s.name, s.pivot, s.items = model, name, Vector(pivot), []

    def item(s, same_as=None, smooth=40):
        it = Item(same_as.number if same_as else s.model.next_item(), smooth); s.items.append(it)
        return it

    def dump(s):
        """Corner lists in metres, y up, z towards the viewer. Our axes are left handed, so turning every face round gives glTF's."""
        seen, pos, nor, col, idx = {}, [], [], [], []
        for it in s.items:
            for pts, nors, c in it.triangles():
                hexcol, kind = color(c)
                rgba = bytes(int(hexcol[i:i+2], 16) for i in (1, 3, 5)) + bytes([kind << 6 | it.number])
                for p, n in zip(pts[::-1], nors[::-1]):
                    q = p - s.pivot
                    key = (round(q.x, 3), round(q.z, 3), round(q.y, 3), round(n.x, 2), round(n.z, 2), round(n.y, 2), rgba)
                    if key not in seen:
                        seen[key] = len(seen); pos += [q.x*.000254, q.z*.000254, q.y*.000254]; nor += [n.x, n.z, n.y]; col.append(rgba)
                    idx.append(seen[key])
        b64 = lambda b: base64.b64encode(b).decode()
        v = s.pivot
        return dict(name=s.name, pivot=[v.x*.000254, v.z*.000254, v.y*.000254], position=b64(struct.pack("<%df" % len(pos), *pos)),
                    normal=b64(struct.pack("<%df" % len(nor), *nor)), color=b64(b"".join(col)), index=b64(struct.pack("<%dI" % len(idx), *idx)))


class Model:
    def __init__(s, type_, layout):
        s.type, s.layout, s.nodes, s.pins, s.extras, s._item = type_, layout, [], {}, {}, 0
        s.body = s.node("body")

    def next_item(s):
        s._item = s._item % 63 + 1
        return s._item

    def node(s, name, pivot=(0, 0, 0)):
        n = Node(s, name, pivot); s.nodes.append(n)
        return n

    def pin(s, id_):
        return next(p["at"] for p in s.layout["pins"] if p["id"] == id_)

    def pins_at(s, z, ids=None):
        """Where wires plug in: exactly over the 2D pins, at height z."""
        for p in s.layout["pins"]:
            if ids is None or p["id"] in ids:
                s.pins[p["id"]] = (p["at"][0]*10, p["at"][1]*10, z)

    def words(s, item, z, pick=lambda t: True, nudge=lambda t: (0, 0)):
        """The same words as the 2D drawing, in the same places. nudge moves one a hair, out from behind something tall."""
        for t in s.layout["texts"]:
            if pick(t):
                dx, dy = nudge(t); text(item, t["s"], t["x"] + dx, t["y"] + dy, z, t["size"], t["fill"] + ":2", t["anchor"], t["up"])

    def save(s, path):
        nodes = [n.dump() for n in s.nodes if n.items]
        pins = {k: [x*.000254, z*.000254, y*.000254] for k, (x, y, z) in s.pins.items()}
        json.dump(dict(type=s.type, nodes=nodes, pins=pins, extras=s.extras), open(path, "w"))


# ---------------------------------------------------------------- words and logo
FONT = {}


def load_font(path):
    raw = open(path, "rb").read(); tables = {}
    for i in range(struct.unpack(">H", raw[12:14])[0]):
        tag, off, clen, olen, _ = struct.unpack(">4sIIII", raw[44+i*20:64+i*20])
        tables[tag] = zlib.decompress(raw[off:off+clen]) if clen < olen else raw[off:off+clen]
    em, cap = struct.unpack(">H", tables[b"head"][18:20])[0], struct.unpack(">h", tables[b"OS/2"][88:90])[0]
    FONT.update(font=bpy.data.fonts.load(path), k=1)
    FONT["k"] = cap / em / max(p[1] for p, *_ in [(q,) for f in glyphs("H") for q in f])


def glyphs(s, curve=1):
    """Filled outline of some words at size 1, baseline at 0, y up: a list of triangles."""
    cu = bpy.data.curves.new("t", "FONT")
    cu.body, cu.font, cu.resolution_u = s, FONT["font"], curve
    return filled(cu)


def filled(data):
    ob = bpy.data.objects.new("t", data); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(ob); bpy.data.curves.remove(data)
    out = []
    for p in me.polygons:
        q = [tuple(me.vertices[i].co[:2]) for i in p.vertices]
        out.append(q if p.normal.z > 0 else q[::-1])
    bpy.data.meshes.remove(me)
    return out


def text(item, s, x, y, z, size, col, anchor="middle", up=False, curve=1):
    fs, k = glyphs(s, curve), FONT["k"]*size
    xs = [p[0] for f in fs for p in f]
    if not xs:
        return
    shift = {"start": 0, "middle": -(min(xs)+max(xs))/2, "end": -max(xs)}[anchor]
    for f in fs:
        q = [((a+shift)*k, b*k) for a, b in f]
        item.mark([(x - b, y - a) if up else (x + a, y - b) for a, b in q][::-1], z, col)


def outlines(d, steps=4):
    """Closed outlines from absolute M H V L C S A Z path data."""
    tok = re.findall(r"[A-Za-z]|-?\d*\.?\d+", d); loops, cur, i, cmd, c2 = [], None, 0, "", None
    def take(k):
        nonlocal i
        i += k
        return [float(t) for t in tok[i-k:i]]
    while i < len(tok):
        if tok[i].isalpha():
            cmd = tok[i]; i += 1
            if cmd == "Z":
                loops.append(cur); continue
        x, y = cur[-1] if cur and cmd != "M" else (0, 0)
        last, c2 = c2, None
        if cmd == "M":
            cur = [tuple(take(2))]; cmd = "L"
        elif cmd == "L":
            cur.append(tuple(take(2)))
        elif cmd == "H":
            cur.append((take(1)[0], y))
        elif cmd == "V":
            cur.append((x, take(1)[0]))
        elif cmd in "CS":
            a = take(2) if cmd == "C" else ([2*x - last[0], 2*y - last[1]] if last else [x, y])
            b, e = take(2), take(2); c2 = b
            for k in range(1, steps + 1):
                t = k / steps
                cur.append(tuple((1-t)**3*o + 3*t*(1-t)**2*p + 3*t*t*(1-t)*q + t**3*r for o, p, q, r in zip((x, y), a, b, e)))
        elif cmd == "A":
            r, _, _, large, sweep, ex, ey = take(7)
            mx, my, hx, hy = (x+ex)/2, (y+ey)/2, (ex-x)/2, (ey-y)/2; h = math.hypot(hx, hy); r = max(r, h)
            f = math.sqrt(max(0, r*r - h*h)) / h * (-1 if large != sweep else 1); ox, oy = mx + hy*f, my - hx*f
            a0, a1 = math.atan2(y-oy, x-ox), math.atan2(ey-oy, ex-ox)
            a1 += 2*math.pi if sweep and a1 < a0 else -2*math.pi if not sweep and a1 > a0 else 0
            n = steps if r > 6 else 2
            cur += [(ox + r*math.cos(a0 + (a1-a0)*k/n), oy + r*math.sin(a0 + (a1-a0)*k/n)) for k in range(1, n + 1)]
        else:
            raise ValueError("unsupported path command " + cmd)
    return [[q for k, q in enumerate(lp) if math.dist(q, lp[k-1]) > 1e-3] for lp in loops]


def inside(p, poly):
    hit = False
    for i, (x1, y1) in enumerate(poly):
        x0, y0 = poly[i-1]
        if (y0 > p[1]) != (y1 > p[1]) and p[0] < (x1-x0)*(p[1]-y0)/(y1-y0) + x0:
            hit = not hit
    return hit


def fill(loops):
    cu = bpy.data.curves.new("shape", "CURVE"); cu.dimensions, cu.fill_mode = "2D", "FRONT"
    for lp in loops:
        sp = cu.splines.new("POLY"); sp.points.add(len(lp) - 1)
        for pt, (x, y) in zip(sp.points, lp):
            pt.co = (x, y, 0, 1)
        sp.use_cyclic_u = True
    return filled(cu)


def logo(item, shapes, x, y, z, height, col):
    """The Banao badge and name. Strokes that overlap are lifted a hair so they never share a plane."""
    k, n = height / 100, 0
    for sh in shapes:
        dx = float((re.findall(r"-?[\d.]+", sh["move"]) or [0])[0]); groups = []
        for lp in outlines(sh["d"]):
            host = next((g for g in groups if all(inside(p, g[0]) for p in lp)), None)
            host.append(lp) if host else groups.append([lp])
        for g in groups:
            for f in fill(g):
                item.mark([(x + (a + dx)*k, y + b*k) for a, b in f], z + n*.012, col)
            n += 1


# ---------------------------------------------------------------- pieces many parts share
def bend(a, b, c, r=4, n=3):
    """a -> b -> c with a rounded corner at b."""
    a, b, c = Vector(a), Vector(b), Vector(c); r = min(r, (a-b).length*.8, (c-b).length*.8)
    p, q = b + (a-b).normalized()*r, b + (c-b).normalized()*r
    return [a] + [(1-t)**2*p + 2*t*(1-t)*b + t*t*q for t in (i/n for i in range(n+1))] + [c]


DEEP = -6      # how far legs go into a hole


def leg(node, path_, x, y, z, r=1.35, seg=6, col="metal"):
    """A wire leg that runs along path_ at height z, then down into the hole at x, y."""
    pts = [(a, b, z) for a, b in path_]
    tail = bend(pts[-1], (x, y, z), (x, y, DEEP))
    node.item().tube(pts[:-1] + tail, r, col, seg, start=False, end=False)


def board(node, x, y, w, h, r, z0, z1, top, edge="edge", holes=()):
    """Circuit board: coloured top, pale edge. Holes are plated rings with the pale table showing through."""
    it = node.item(); it.box(x, y, w, h, z0, z1, edge, top, r, 3)
    for hx, hy, hr in holes:
        it.mark(disc(hx, hy, hr + 1.8, 16), z1, "metal"); it.mark(disc(hx, hy, hr - .4, 16), z1 + .06, "cream")
    return it


def chip(node, x, y, w, h, z0, z1, legs, dot=None):
    """legs: (x, y, w, h) boxes under the body, in the drawing."""
    lg = node.item()
    for a, b, c, d in legs:
        lg.box(a, b, c, d, z0, z0 + 1.6, "metal")
    it = node.item(); it.box(x, y, w, h, z0 + .8, z1, "plastic", r=0, bevel=.6)
    if dot:
        it.mark(disc(*dot, 8), z1, "metal.dark")
    return it


def small_chip(node, x, y, w, h, z0):
    return chip(node, x, y, w, h, z0, z0 + 6, [(x + w/4*(i+.5) - 1.3, y - 3, 2.6, h + 6) for i in range(4)], (x+3.6, y+h-3.6, 1.1))


def trimmer(node, x, y, z0):
    it = node.item(); it.box(x, y, 18, 18, z0, z0 + 13, "sky", r=1.5, n=2)
    s = node.item(); s.lathe(x+9, y+8.2, [(5.4, z0+13), (5.4, z0+15)], "metal", 14)
    for w, h in ((8, 1.6), (1.6, 8)):
        s.mark(rrect(x+9-w/2, y+8.2-h/2, w, h), z0 + 15, "ink")


def chip_resistor(node, x, y, z0):
    it = node.item(); it.box(x-5, y-2.6, 10, 5.2, z0, z0 + 2.6, "metal"); it.mark(rrect(x-2.6, y-2.6, 5.2, 5.2), z0 + 2.6, "bread.dark")


def lamp(model, name, x, y, w, h, z0, col):
    model.node("state_" + name, (x + w/2, y + h/2, z0)).item().box(x, y, w, h, z0, z0 + 3, col, bevel=.7)


def header(model, names, x0, block_y, pin_y, z):
    """Black strip whose pins turn down into the breadboard. z: height of the pins."""
    n = model.body; it = n.item()
    it.box(x0-5, block_y, len(names)*10, 8, z - 3, z + 3, "plastic", bevel=.8)
    for i in range(len(names)):
        x = x0 + i*10
        n.item().tube(bend((x, block_y + 7, z), (x, pin_y, z), (x, pin_y, DEEP), 2, 2), 1.5, "metal", 4, start=False, end=False)
