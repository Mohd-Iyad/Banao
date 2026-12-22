"""Banao 3D style preview. Throwaway mockup, not production models.

  blender --background --factory-startup --python build_scene.py -- [--ss 3] [--samples 32] [--tmp DIR]

Everything is generated here from dimensions in millimetres: no imported meshes, textures or images.
Cycles renders plain data (material id, object id, normal, depth, sun shadow, occlusion) and
numpy turns that into flat three-tone colour with ink outlines, like a browser post pass would.
Axes: x = board length, y = board width, z = up. Origin = front-left corner of the board.
"""
import argparse, math, os, re, sys, tempfile, time
import bpy
import numpy as np
from mathutils import Matrix, Vector

ap = argparse.ArgumentParser()
ap.add_argument("--ss", type=int, default=3)
ap.add_argument("--samples", type=int, default=64)
ap.add_argument("--tmp", default=tempfile.gettempdir())
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
OUT = os.path.dirname(os.path.abspath(__file__))
W, H, SS = 1600, 1500, args.ss
ELEV, MARGIN = 40.0, 0.035
P = 2.54
MIL = 0.0254
for o in list(bpy.data.objects):      # start from an empty scene
    bpy.data.objects.remove(o)

# ---------------------------------------------------------------- materials
INK = "#141A2C"
MATS = {}   # name -> dict(i, hex, dark, pit, glow, gloss)


def material(name, hexcol, dark=False, pit=False, gloss=False, flat=False):
    """dark: the hex is the middle tone, so dark plastic still shows its form."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.pass_index = len(MATS) + 1
    m.cycles.emission_sampling = "NONE"
    nt = m.node_tree
    nt.nodes.clear()
    out, add, dif, emi, ao, comb = (nt.nodes.new(t) for t in (
        "ShaderNodeOutputMaterial", "ShaderNodeAddShader", "ShaderNodeBsdfDiffuse",
        "ShaderNodeEmission", "ShaderNodeAmbientOcclusion", "ShaderNodeCombineColor"))
    dif.inputs["Color"].default_value = (1, 0, 0, 1)      # red channel = sun
    ao.inputs["Distance"].default_value = 9.0
    nt.links.new(ao.outputs["AO"], comb.inputs["Green"])  # green channel = occlusion
    nt.links.new(comb.outputs[0], emi.inputs["Color"])
    nt.links.new(dif.outputs[0], add.inputs[0])
    nt.links.new(emi.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], out.inputs["Surface"])
    MATS[name] = dict(i=m.pass_index, hex=hexcol, dark=dark, pit=pit, gloss=gloss, flat=flat, m=m)
    return name


material("ground", "#5B4630")
material("board", "#4566B5"); material("edge", "#D9B98A"); material("silk", "#FFFAF0", flat=True)
material("plastic", "#2B3040", dark=True); material("metal", "#D8D2C4")
material("bread", "#F4EAD6"); material("breadpit", "#7A6A52", pit=True)
material("hole", "#0D111E", pit=True); material("cavity", "#2B3040")
material("print", "#847353", flat=True)
material("railred", "#BA3627", flat=True); material("railblue", "#2A4BA0", flat=True)
material("w_red", "#BA3627"); material("w_black", "#2B3040", dark=True)
material("w_yellow", "#FBDC79"); material("w_green", "#21886E")
material("knob", "#4566B5"); material("pointer", "#FFFAF0", flat=True)
material("resbody", "#D9B98A"); material("brown", "#74492A"); material("gold", "#C2922E")
material("lens", "#D2402F", gloss=True)
material("button", "#BA3627"); material("smdled", "#FCE7B8"); material("chipmark", "#847F86", flat=True)

# Banao badge logo (blue B tile and name): x offset, path data. 488 x 100 units, y down.
LOGO_W, LOGO_H = 488, 100
LOGO = [
    (0, "M20 0H80A20 20 0 0 1 100 20V80A20 20 0 0 1 80 100H20A20 20 0 0 1 0 80V20A20 20 0 0 1 20 0ZM22 16H56A20 20 0 0 1 72 48A20 20 0 0 1 60 84H22A2 2 0 0 1 20 82V74A2 2 0 0 1 22 72H60A8 8 0 0 0 60 56H22A2 2 0 0 1 20 54V46A2 2 0 0 1 22 44H56A8 8 0 0 0 56 28H22A2 2 0 0 1 20 26V18A2 2 0 0 1 22 16ZM20 31.5H29V40.5H20ZM20 59.5H29V68.5H20Z"),
    (126, "M6 0H36C52 0 63 10 63 26C63 35 59 42 53 46C62 50 69 59 69 71C69 88 57 100 40 100H6A6 6 0 0 1 0 94V6A6 6 0 0 1 6 0ZM19 17V40H34C40.5 40 44 35.500 44 28.500S40.500 17 34 17ZM19 57V83H39C46 83 50 77.500 50 70S46 57 39 57Z"),
    (203, "M28 30C11 30 0 44 0 65S11 100 28 100S53 86 53 65S44 30 28 30ZM31 47C39 47 43 54 43 65S39 83 31 83S19 76 19 65S23 47 31 47Z"),
    (203, "M48 30H57A5 5 0 0 1 62 35V95A5 5 0 0 1 57 100H48A5 5 0 0 1 43 95V35A5 5 0 0 1 48 30Z"),
    (279, "M5 30H14A5 5 0 0 1 19 35V95A5 5 0 0 1 14 100H5A5 5 0 0 1 0 95V35A5 5 0 0 1 5 30Z"),
    (279, "M12 52C17 37 26 30 37 30C51 30 59 39 59 54V95A5 5 0 0 1 54 100H45A5 5 0 0 1 40 95V58C40 51 37 47 30.500 47C23 47 19 52 19 60H12Z"),
    (349, "M28 30C11 30 0 44 0 65S11 100 28 100S53 86 53 65S44 30 28 30ZM31 47C39 47 43 54 43 65S39 83 31 83S19 76 19 65S23 47 31 47Z"),
    (349, "M48 30H57A5 5 0 0 1 62 35V95A5 5 0 0 1 57 100H48A5 5 0 0 1 43 95V35A5 5 0 0 1 48 30Z"),
    (422, "M33 30C12.500 30 0 44 0 65S12.500 100 33 100S66 86 66 65S53.500 30 33 30ZM33 47C42 47 47 54 47 65S42 83 33 83S19 76 19 65S24 47 33 47Z"),
]

# ---------------------------------------------------------------- mesh helpers
_next_id = [1]


def new_id():
    _next_id[0] += 1
    return _next_id[0]


def finish(me, name, oid, mats, smooth=40):
    for n in mats:
        me.materials.append(MATS[n]["m"])
    me.validate()
    for p in me.polygons:
        p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(smooth))
    ob = bpy.data.objects.new(name, me)
    ob.pass_index = oid
    bpy.context.scene.collection.objects.link(ob)
    return ob


class B:
    """Small mesh builder. Faces carry a material name."""
    def __init__(s, name, oid=None):
        s.name, s.v, s.f, s.m, s.oid = name, [], [], [], oid or new_id()

    def face(s, pts, mat):
        n = len(s.v)
        s.v += [tuple(p) for p in pts]
        s.f.append(tuple(range(n, n + len(pts))))
        s.m.append(mat)
        return s

    def grid(s, rings, mats, close=True):
        """Skin between equal-length rings of points; mats = one name, or one per band."""
        n0, k = len(s.v), len(rings[0])
        for r in rings:
            s.v += [tuple(p) for p in r]
        for a in range(len(rings) - 1):
            for b in range(k if close else k - 1):
                c = (b + 1) % k
                s.f.append((n0 + a*k + b, n0 + a*k + c, n0 + (a+1)*k + c, n0 + (a+1)*k + b))
                s.m.append(mats if isinstance(mats, str) else mats[a])

    def prism(s, poly, z0, z1, side, top=None, inset=0.0):
        """poly is counter-clockwise. inset narrows the top, for moulded parts."""
        cx = sum(p[0] for p in poly) / len(poly); cy = sum(p[1] for p in poly) / len(poly)
        def shrink(p):
            dx, dy = p[0] - cx, p[1] - cy
            return (p[0] - math.copysign(min(inset, abs(dx)), dx), p[1] - math.copysign(min(inset, abs(dy)), dy))
        up = [shrink(p) for p in poly] if inset else poly
        s.grid([[(x, y, z0) for x, y in poly], [(x, y, z1) for x, y in up]], side)
        if top != "open":
            s.face([(x, y, z1) for x, y in up], top or side)
        return s

    def box(s, cx, cy, z0, w, d, h, side, top=None, r=0.0, inset=0.0):
        return s.prism(rrect(cx, cy, w, d, r), z0, z0 + h, side, top, inset)

    def lathe(s, cx, cy, prof, mats, seg=32):
        """prof: (radius, z) from the bottom up."""
        rings = [[(cx + r*math.cos(2*math.pi*i/seg), cy + r*math.sin(2*math.pi*i/seg), z)
                  for i in range(seg)] for r, z in prof]
        s.grid(rings, mats)
        if prof[-1][0] > 0.02:
            s.face(rings[-1], mats if isinstance(mats, str) else mats[-1])
        return s

    def tube(s, pts, rad, mats, seg=12, cap=True):
        """Swept tube. rad may be a number or one radius per point."""
        pts = [Vector(p) for p in pts]
        n = len(pts)
        rad = rad if isinstance(rad, (list, tuple)) else [rad] * n
        tang = [(pts[min(i+1, n-1)] - pts[max(i-1, 0)]).normalized() for i in range(n)]
        u = tang[0].orthogonal().normalized()
        rings = []
        for i in range(n):
            u = (u - tang[i] * u.dot(tang[i])).normalized()
            v = tang[i].cross(u)
            rings.append([pts[i] + rad[i]*(math.cos(2*math.pi*j/seg)*u + math.sin(2*math.pi*j/seg)*v)
                          for j in range(seg)])
        s.grid(rings, mats)
        if cap:
            first, last = (mats, mats) if isinstance(mats, str) else (mats[0], mats[-1])
            s.face(rings[0][::-1], first); s.face(rings[-1], last)
        return s

    def pits(s, xs, ys, x0, x1, y0, y1, z, size, depth, top, pit):
        """Flat plate with a square blind hole at every xs, ys crossing."""
        h = size / 2
        gx = sorted([x0, x1] + [x + d for x in xs for d in (-h, h)])
        gy = sorted([y0, y1] + [y + d for y in ys for d in (-h, h)])
        for i in range(len(gx) - 1):
            for j in range(len(gy) - 1):
                a, b, c, d = gx[i], gx[i+1], gy[j], gy[j+1]
                if i % 2 and j % 2:
                    q = [(a, c), (b, c), (b, d), (a, d)]
                    for k in range(4):
                        (px, py), (qx, qy) = q[k], q[(k+1) % 4]
                        s.face([(px, py, z), (px, py, z-depth), (qx, qy, z-depth), (qx, qy, z)][::-1], pit)
                    s.face([(x, y, z - depth) for x, y in q], pit)
                else:
                    s.face([(a, c, z), (b, c, z), (b, d, z), (a, d, z)], top)
        return s

    def done(s, smooth=40):
        names = sorted(set(s.m))
        me = bpy.data.meshes.new(s.name)
        me.from_pydata(s.v, [], s.f)
        for p, m in zip(me.polygons, s.m):
            p.material_index = names.index(m)
        import bmesh
        bm = bmesh.new(); bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        bm.to_mesh(me); bm.free()
        return finish(me, s.name, s.oid, names, smooth)


def arc(cx, cy, r, a0, a1, n=6):
    return [(cx + r*math.cos(math.radians(a0 + (a1-a0)*i/n)), cy + r*math.sin(math.radians(a0 + (a1-a0)*i/n)))
            for i in range(n + 1)]


def rrect(cx, cy, w, d, r=0.0):
    x0, x1, y0, y1 = cx - w/2, cx + w/2, cy - d/2, cy + d/2
    if r <= 0:
        return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    return (arc(x1-r, y0+r, r, -90, 0) + arc(x1-r, y1-r, r, 0, 90)
            + arc(x0+r, y1-r, r, 90, 180) + arc(x0+r, y0+r, r, 180, 270))


def cut_plate(name, loops, depth, mtx, pick, oid):
    """Extrude an outline with holes. loops[0] = outline; pick(normal, centre) -> material."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions, cu.fill_mode, cu.extrude = "2D", "BOTH", depth / 2
    for lp in loops:
        sp = cu.splines.new("POLY")
        sp.points.add(len(lp) - 1)
        for pt, (x, y) in zip(sp.points, lp):
            pt.co = (x, y, 0, 1)
        sp.use_cyclic_u = True
    me = to_mesh(cu, name)
    me.transform(mtx @ Matrix.Translation((0, 0, depth / 2)))
    me.update()
    names = []
    for p in me.polygons:
        n = pick(p.normal, p.center)
        if n not in names:
            names.append(n)
        p.material_index = names.index(n)
    return finish(me, name, oid, names)


def to_mesh(data, name):
    ob = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    bpy.data.objects.remove(ob)
    me.materials.clear()
    return me


def label(txt, x, y, z, size, mat, oid, rot=0, ax="CENTER", ay="CENTER", bold=0.012):
    cu = bpy.data.curves.new("t", "FONT")
    cu.body, cu.size, cu.align_x, cu.align_y, cu.offset = txt, size, ax, ay, bold * size
    cu.resolution_u = 3
    me = to_mesh(cu, "label " + txt)
    me.transform(Matrix.Translation((x, y, z + 0.04)) @ Matrix.Rotation(math.radians(rot), 4, "Z"))
    return finish(me, "label " + txt, oid, [mat])


def svg_loops(d, steps=8):
    """Closed outlines from SVG path data. Handles absolute M H V L C S A Z with circular arcs."""
    tok = re.findall(r"[A-Za-z]|-?\d*\.?\d+", d)
    loops, cur, i, cmd, c2 = [], None, 0, "", None
    def take(k):
        nonlocal i
        i += k
        return [float(t) for t in tok[i-k:i]]
    while i < len(tok):
        if tok[i].isalpha():
            cmd = tok[i]; i += 1
            if cmd == "Z":
                loops.append(cur)
                continue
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
            b, e = take(2), take(2)
            c2 = b
            for k in range(1, steps + 1):
                t = k / steps
                cur.append(tuple((1-t)**3*o + 3*t*(1-t)**2*p + 3*t*t*(1-t)*q + t**3*r
                                 for o, p, q, r in zip((x, y), a, b, e)))
        elif cmd == "A":
            r, _, _, large, sweep, ex, ey = take(7)
            mx, my, hx, hy = (x+ex)/2, (y+ey)/2, (ex-x)/2, (ey-y)/2
            h = math.hypot(hx, hy); r = max(r, h)
            f = math.sqrt(max(0, r*r - h*h)) / h * (-1 if large != sweep else 1)
            ox, oy = mx + hy*f, my - hx*f
            a0, a1 = math.atan2(y-oy, x-ox), math.atan2(ey-oy, ex-ox)
            if sweep and a1 < a0:
                a1 += 2*math.pi
            if not sweep and a1 > a0:
                a1 -= 2*math.pi
            cur += [(ox + r*math.cos(a0 + (a1-a0)*k/steps), oy + r*math.sin(a0 + (a1-a0)*k/steps))
                    for k in range(1, steps + 1)]
        else:
            raise ValueError("unsupported path command " + cmd)
    out = []
    for lp in loops:      # drop repeated points, they upset the fill
        lp = [q for k, q in enumerate(lp) if math.dist(q, lp[k-1]) > 1e-3]
        out.append(lp)
    return out


def logo(x, y, z, length, mat, oid):
    """The badge as flat silkscreen, centred on x, y. Cut-outs are real holes."""
    k = length / LOGO_W
    for n, (off, d) in enumerate(LOGO):
        cu = bpy.data.curves.new("logo", "CURVE")
        cu.dimensions, cu.fill_mode = "2D", "FRONT"
        for lp in svg_loops(d):
            sp = cu.splines.new("POLY")
            sp.points.add(len(lp) - 1)
            for pt, (u, v) in zip(sp.points, lp):
                pt.co = ((u + off - LOGO_W/2)*k, (LOGO_H/2 - v)*k, 0, 1)
            sp.use_cyclic_u = True
        me = to_mesh(cu, "logo")
        if me.polygons and me.polygons[0].normal.z < 0:
            me.flip_normals()
        me.transform(Matrix.Translation((x, y, z + .04 + n*.003)))     # overlapping strokes must not share a plane
        finish(me, "logo", oid, [mat])


def decal(pts, z, mat, oid):
    b = B("mark", oid); b.face([(x, y, z + 0.035) for x, y in pts], mat); return b.done()


# ---------------------------------------------------------------- Uno-compatible board
TOP = 1.6                      # board thickness
HDR = TOP + 8.5                # header top
pcb = new_id()
outline = [(0, 0), (64.52, 0), (66.04, 1.52), (66.04, 12.7), (68.6, 15.24), (68.6, 48.26), (66.04, 50.8),
           (66.04, 51.9), (64.52, 53.4), (0, 53.4)]
drills = [(15.24, 50.8), (13.97, 2.54), (66.04, 17.78), (66.04, 45.72)]
cut_plate("board", [outline] + [arc(x, y, 1.6, 0, 345, 23) for x, y in drills], TOP, Matrix(),
          lambda n, c: "board" if n.z > .5 else "edge", pcb)

PINS = {}


def count(what):
    print("TRIANGLES so far,", what, sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == "MESH" for p in o.data.polygons))


def header(first_mil, names, y):
    xs = [first_mil*MIL + i*P for i in range(len(names))]
    b = B("header"); x0, x1 = xs[0] - P/2, xs[-1] + P/2
    b.prism([(x0, y-P/2), (x1, y-P/2), (x1, y+P/2), (x0, y+P/2)], TOP, HDR, "plastic", "open")
    b.pits(xs, [y], x0, x1, y-P/2, y+P/2, HDR, 1.1, 2.5, "plastic", "hole").done()
    back = y > 26
    for x, n in zip(xs, names):
        PINS.setdefault(n, (x, y, HDR))
        if n and back:
            label(n, x, y - 1.9, TOP, 2.1, "silk", pcb, -90, "LEFT", bold=.025)
        elif n:     # the board is hidden behind this header, so its labels sit on the front face
            ob = label(n, 0, 0, 0, 1.95, "silk", b.oid, 0, "LEFT", bold=.02)
            ob.data.transform(Matrix(((0, 1, 0, x), (0, 0, -1, y - P/2), (-1, 0, 0, HDR - .9), (0, 0, 0, 1))))


header(740, ["SCL", "SDA", "AREF", "GND  ", "13", "12", "~11", "~10", "~9", "8"], 50.8)
header(1800, ["7", "~6", "~5", "4", "~3", "2", "TX 1", "RX 0"], 50.8)
header(1100, ["", "IOREF", "RESET", "3.3V", "5V", "GND", "GND ", "VIN"], 2.54)
header(2000, ["A0", "A1", "A2", "A3", "A4", "A5"], 2.54)

# USB socket: a metal shell, open to the left
YZX = Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))    # local x,y,z -> world y,z,x


def shell(name, xf, depth, xb, loops, inner, mat, oid):
    ob = cut_plate(name, loops, depth, Matrix.Translation((xf, 0, 0)) @ YZX,
                   lambda n, c: mat, oid)
    (ay, az), (by, bz) = [(min(p[k] for p in loops[0])) for k in (0, 1)], [(max(p[k] for p in loops[0])) for k in (0, 1)]
    cut_plate(name + " back", loops[:1], xb - xf - depth, Matrix.Translation((xf + depth, 0, 0)) @ YZX,
              lambda n, c: mat, oid)
    b = B(name + " cavity", oid)
    q = [(xf + depth - .05, y, z) for y, z in ((ay+.3, az+.3), (ay+.3, bz-.3), (by-.3, bz-.3), (by-.3, az+.3))]
    b.face(q, inner).done()
    return ob


usb = new_id()
uy, uz = 38.1, TOP
shell("usb", -6.3, 7, 10, [rrect(uy, uz + 5.5, 12, 11, .5),
      [(uy-4.4, uz+1.5), (uy+4.4, uz+1.5), (uy+4.4, uz+7.4), (uy+2.8, uz+9.3), (uy-2.8, uz+9.3), (uy-4.4, uz+7.4)]],
      "cavity", "metal", usb)
B("usb tongue").box(-2.2, uy, uz + 3.7, 5.4, 5.4, 3.2, "silk").done()

jack = new_id()
jy = 8.2
shell("jack", -1.8, 6, 4.3, [rrect(jy, TOP + 5.5, 9, 11, .6), arc(jy, TOP + 5.9, 3.2, 0, 345, 23)],
      "hole", "plastic", jack)
B("jack body", jack).box(7.8, jy, TOP, 7.6, 9, 6, "plastic").done()
b = B("jack barrel", jack)
b.tube([(4.2, jy, TOP + 5.6), (11.6, jy, TOP + 5.6)], 4.2, "plastic", 32).done()
B("jack pin").tube([(4, jy, TOP + 5.9), (-1.2, jy, TOP + 5.9)], .9, "metal", 14).done()

# main chip, 28 legs
cx, cy = 45.5, 19.3
legs = B("chip legs")
for i in range(14):
    x = cx + (i - 6.5) * P
    for sgn in (-1, 1):
        legs.box(x, cy + sgn*3.75, TOP + 2.2, 1.3, .8, .45, "metal")
        legs.box(x, cy + sgn*4.0, TOP, .8, .4, 2.3, "metal")
legs.done()
chip = new_id()
B("chip", chip).box(cx, cy, TOP + .7, 35.6, 6.9, 3.6, "plastic", inset=.35).done()
ct = TOP + 4.3
decal([(cx-17.4, cy-1.1)] + [(cx-17.4 + 1.1*math.cos(math.radians(a)), cy + 1.1*math.sin(math.radians(a))) for a in range(-75, 90, 15)] + [(cx-17.4, cy+1.1)], ct, "hole", chip)
decal(arc(cx-15.2, cy-2.1, .5, 0, 330, 11), ct, "chipmark", chip)


def flat_chip(x, y, s, n, pitch):
    lg = B("small legs")
    for i in range(n):
        o = (i - (n-1)/2) * pitch
        for dx, dy, w, d in ((o, -s/2-.5, .4, 1), (o, s/2+.5, .4, 1), (-s/2-.5, o, 1, .4), (s/2+.5, o, 1, .4)):
            lg.box(x+dx, y+dy, TOP, w, d, .35, "metal")
    lg.done()
    o = new_id()
    B("small chip", o).box(x, y, TOP + .2, s, s, 1.3, "plastic").done()
    decal(arc(x-s/2+1.1, y-s/2+1.1, .45, 0, 330, 11), TOP + 1.5, "chipmark", o)


flat_chip(20.6, 36.6, 5.6, 6, .8)

# crystal can
o = new_id()
B("crystal foot", o).box(20.6, 27.4, TOP, 11.6, 5, .5, "metal", r=2.49).done()
B("crystal", o).box(20.6, 27.4, TOP + .5, 10.4, 3.9, 3, "metal", r=1.94).done()

# can capacitors
for x, y in ((21, 15.6), (21, 7.2)):
    o = new_id()
    B("cap foot", o).box(x, y, TOP, 6.8, 6.8, .9, "plastic", r=.8).done()
    B("cap", o).lathe(x, y, [(3, TOP+.9), (3, TOP+1.5), (3.15, TOP+1.8), (3.15, TOP+6.2), (2.9, TOP+6.5)], "metal").done(50)
    a = [(x + 2.7*math.cos(math.radians(t)), y + 2.7*math.sin(math.radians(t))) for t in range(120, 241, 10)]
    decal(a, TOP + 6.5, "plastic", o)

# regulator, reset button, programming pins
B("regulator tab").box(8.2, 22.6, TOP, 3.2, 1.6, .5, "metal").done()
B("regulator").box(8.2, 20, TOP, 6.6, 3.8, 1.8, "plastic", inset=.15).done()
B("button base").box(60.4, 36.9, TOP, 6, 6, 3.4, "metal", r=.5).done()
B("button").lathe(60.4, 36.9, [(1.8, TOP+3.4), (1.8, TOP+4.7), (1.6, TOP+4.9)], "button").done()
b = B("isp base")
b.box(64.6, 30.5, TOP, 5.08, 7.62, 2.5, "plastic").done()
b = B("isp pins")
for i in range(3):
    for j in range(2):
        b.box(64.6 + (j-.5)*P, 30.5 + (i-1)*P, TOP + 2.5, .75, .75, 5, "metal")
b.done()


def passive(x, y, rot=0, mid="edge"):
    b = B("passive")
    w, d = (2.4, 1.3) if not rot else (1.3, 2.4)
    b.box(x, y, TOP, w, d, .7, "metal").done()
    w, d = (1.4, 1.3) if not rot else (1.3, 1.4)
    B("passive mid").box(x, y, TOP, w + .02, d + .02, .85, mid).done()


for x, y, r, m in ((12.4, 31, 1, "resbody"), (14.8+13.8, 31.6, 1, "resbody"), (12.4, 45, 0, "resbody"), (8.4, 48, 1, "plastic"),
                   (13.6, 16.8, 0, "plastic"), (13.6, 13.6, 0, "resbody"), 
                   (57, 26.8, 0, "resbody"), (53, 26.8, 0, "plastic")):
    passive(x, y, r, m)
for x, y, t in ((33.4, 40.2, "L"), (37.4, 40.2, "TX"), (41.4, 40.2, "RX"), (58.4, 32.0, "ON")):
    passive(x, y, 0, "smdled")
    label(t, x, y - 2.1, TOP, 1.8, "silk", pcb, 0, bold=.02)
logo(40.2, 31.6, TOP, 16, "silk", pcb)

# ---------------------------------------------------------------- half-size breadboard
count("board")
BX, BY, BZ = 9.3, -37.6, 8.5
bb = new_id()
col = lambda i: BX + (i - 15.5) * P
rail = lambda i: BX + (i - 15) * P
ROW = {r: BY + v * P for r, v in zip("abcdefghij", (-5.5, -4.5, -3.5, -2.5, -1.5, 1.5, 2.5, 3.5, 4.5, 5.5))}
RAIL = {"+": BY + 8.5*P, "-": BY + 7.5*P, "+2": BY - 7.5*P, "-2": BY - 8.5*P}
b = B("breadboard", bb)
hw, hd, cr = 41, 27.3, 1.6
poly = rrect(BX, BY, 2*hw, 2*hd, cr)
b.prism(poly, 0, BZ, "bread", "open")
rx = [rail(i) for i in range(1, 30) if i % 6]
cxs = [col(i) for i in range(1, 31)]
bands = [(BY-hd+cr, BY-6.5*P, rx, [RAIL["-2"], RAIL["+2"]]), (BY-6.5*P, BY-1.5, cxs, [ROW[r] for r in "abcde"]),
         (BY+1.5, BY+6.5*P, cxs, [ROW[r] for r in "fghij"]), (BY+6.5*P, BY+hd-cr, rx, [RAIL["-"], RAIL["+"]])]
x0, x1 = BX - hw + cr, BX + hw - cr
for y0, y1, xs, ys in bands:
    b.pits(xs, ys, x0, x1, y0, y1, BZ, 1.15, 2.2, "bread", "breadpit")
# rounded margins, and the centre groove
b.face([(x, y, BZ) for x, y in poly if x >= x1 - 1e-6], "bread")
b.face([(x, y, BZ) for x, y in poly if x <= x0 + 1e-6], "bread")
for s in (-1, 1):
    ya, yb = BY + s*(hd-cr), BY + s*hd
    b.face([(x0, min(ya, yb), BZ), (x1, min(ya, yb), BZ), (x1, max(ya, yb), BZ), (x0, max(ya, yb), BZ)], "bread")
b.face([(x0, BY-1.5, BZ-2), (x1, BY-1.5, BZ-2), (x1, BY+1.5, BZ-2), (x0, BY+1.5, BZ-2)], "bread")
b.face([(x0, BY+1.5, BZ-2), (x1, BY+1.5, BZ-2), (x1, BY+1.5, BZ), (x0, BY+1.5, BZ)], "bread")
b.face([(x0, BY-1.5, BZ), (x1, BY-1.5, BZ), (x1, BY-1.5, BZ-2), (x0, BY-1.5, BZ-2)], "bread")
b.face([(x0, BY-1.5, BZ), (x0, BY-1.5, BZ-2), (x0, BY+1.5, BZ-2), (x0, BY+1.5, BZ)], "bread")
b.face([(x1, BY-1.5, BZ-2), (x1, BY-1.5, BZ), (x1, BY+1.5, BZ), (x1, BY+1.5, BZ-2)], "bread")
b.done()
for y, m in ((9.45, "railred"), (6.75, "railblue"), (-6.75, "railred"), (-9.45, "railblue")):
    ly = BY + y*P
    decal([(rail(1)-1, ly-.25), (rail(29)+1, ly-.25), (rail(29)+1, ly+.25), (rail(1)-1, ly+.25)], BZ, m, bb)
for r in ROW:
    for x in (col(1) - 2.5, col(30) + 2.5):
        label(r, x, ROW[r], BZ, 1.9, "print", bb)
for i in (1, 5, 10, 15, 20, 25, 30):
    label(str(i), col(i), BY - 6.27*P, BZ, 1.6, "print", bb)
    label(str(i), col(i), BY + 6.2*P, BZ, 1.6, "print", bb)
for k, m in (("+", "railred"), ("-", "railblue"), ("+2", "railred"), ("-2", "railblue")):
    for x in (rail(1) - 2.7, rail(29) + 2.7):
        w, t = 1.5, .4
        decal([(x-w/2, RAIL[k]-t/2), (x+w/2, RAIL[k]-t/2), (x+w/2, RAIL[k]+t/2), (x-w/2, RAIL[k]+t/2)], BZ, m, bb)
        if k[0] == "+":
            decal([(x-t/2, RAIL[k]-w/2), (x+t/2, RAIL[k]-w/2), (x+t/2, RAIL[k]+w/2), (x-t/2, RAIL[k]+w/2)], BZ, m, bb)

# ---------------------------------------------------------------- parts on the breadboard
count("+ breadboard")
def lead(pts, r=.36):
    B("lead").tube(pts, r, "metal", 10).done()


def bend(a, b, c, r=1.0, n=5):
    """a -> b -> c with a rounded corner at b."""
    a, b, c = Vector(a), Vector(b), Vector(c)
    p, q = b + (a-b).normalized()*r, b + (c-b).normalized()*r
    return [a] + [(1-t)**2*p + 2*t*(1-t)*b + t*t*q for t in (i/n for i in range(n+1))] + [c]


# potentiometer: outer legs col 25 and 29, wiper col 27, legs in row g
px, py = col(27), ROW["g"] - 10.4
pot = new_id()
B("pot base", pot).box(px, py, BZ, 16, 14, 4.6, "plastic", r=1.2).done()
B("pot plate").box(px, py, BZ + 4.6, 16, 14, 1.3, "metal", r=1.2).done()
B("pot collar").lathe(px, py, [(4.2, BZ+5.9), (4.2, BZ+7.2)], "metal").done()
knob = new_id()
kz = BZ + 7.2
B("knob", knob).lathe(px, py, [(6.3, kz), (6.3, kz+1.6), (5.6, kz+1.6), (5.1, kz+7.6), (4.5, kz+8.2)], "knob", 40).done(35)
a = math.radians(205)      # pointer direction
d, n = Vector((math.cos(a), math.sin(a))), Vector((-math.sin(a), math.cos(a)))
decal([tuple(d*s + n*t + Vector((px, py))) for s, t in ((.6, -.55), (4.4, -.55), (4.4, .55), (.6, .55))][::1], kz + 8.2, "pointer", knob)
for c in (25, 27, 29):
    lead(bend((col(c), py + 6.8, BZ + 3.4), (col(c), ROW["g"], BZ + 3.4), (col(c), ROW["g"], BZ - 2)), .5)

# 220 ohm resistor, row f, col 13 to 18: red red brown gold
rz, ry = BZ + 2.4, ROW["f"]
xa, xb = col(13), col(18)
mid = (xa + xb) / 2
lead(bend((mid, ry, rz), (xa, ry, rz), (xa, ry, BZ - 2)), .33)
lead(bend((mid, ry, rz), (xb, ry, rz), (xb, ry, BZ - 2)), .33)
prof = [(-3.5, .5), (-3.35, 1.05), (-3.0, 1.35), (-2.3, 1.38), (-1.75, 1.18), (-1.3, 1.12), (-.65, 1.12), (-.15, 1.12), (.5, 1.12),
        (1.0, 1.12), (1.7, 1.18), (2.0, 1.32), (2.7, 1.38), (3.0, 1.35), (3.35, 1.05), (3.5, .5)]
bm = ["resbody"]*2 + ["w_red"] + ["resbody"]*2 + ["w_red"] + ["resbody"] + ["brown"] + ["resbody"]*3 + ["gold"] + ["resbody"]*3
B("resistor").tube([(mid + x, ry, rz) for x, _ in prof], [r*1.08 for _, r in prof], bm, 20).done(60)

# red LED, row h: anode col 13, cathode col 12
lx, ly, lz = (col(12) + col(13)) / 2, ROW["h"], BZ + 5
lead([(col(13), ly, lz), (col(13), ly, BZ - 2)], .33)
lead([(col(12), ly, lz), (col(12), ly, BZ - 2)], .33)
R = 2.5
prof = [(2.95, lz), (2.95, lz+1), (R, lz+1), (R, lz+5.6)] + [
    (R*math.cos(math.radians(t)), lz + 5.6 + R*math.sin(math.radians(t))) for t in range(10, 90, 10)] + [(.03, lz+5.6+R)]
B("led").lathe(lx, ly, prof, "lens", 32).done(50)
LED = Vector((lx, ly, lz + 5))

# ---------------------------------------------------------------- wires
count("+ parts")
def wire(a, b, colour, rise, lean=(0, 0)):
    """Arc between two holes: a sleeve at each end and a metal pin inside the hole."""
    a, b = Vector(a), Vector(b)
    oid, up = new_id(), Vector((0, 0, 1))
    boot = 5.0
    s, e = a + up*(boot+.4), b + up*(boot+.4)
    h1 = rise + max(0, e.z - s.z); h2 = rise + max(0, s.z - e.z)
    c1, c2 = s + up*h1 + Vector((*lean, 0)), e + up*h2 + Vector((*lean, 0))
    N = 44
    pts = [(1-t)**3*s + 3*t*(1-t)**2*c1 + 3*t*t*(1-t)*c2 + t**3*e for t in (i/N for i in range(N+1))]
    B("wire", oid).tube([s - up*.5] + pts + [e - up*.5], .92, colour, 14).done()
    for p in (a, b):
        B("sleeve", oid).lathe(p.x, p.y, [(.95, p.z+.35), (1.2, p.z+.6), (1.2, p.z+boot-.2), (1.0, p.z+boot+.4)], colour, 20).done(50)
        B("pin").tube([p + up*.6, p - up*2], .34, "metal", 8).done()


at = lambda c, r: (col(c), ROW[r], BZ)
rl = lambda i, k: (rail(i), RAIL[k], BZ)
wire(PINS["5V"], at(25, "j"), "w_red", 11)
wire(PINS["A0"], at(27, "j"), "w_yellow", 23)
wire(PINS["GND "], rl(28, "-"), "w_black", 6.5)
wire(rl(29, "-"), at(29, "j"), "w_black", 7)
wire(rl(8, "-"), at(12, "j"), "w_black", 9)
wire(PINS["~9"], at(18, "j"), "w_green", 30)

tris = sum(len(p.vertices) - 2 for o in bpy.context.scene.objects if o.type == "MESH" for p in o.data.polygons)
bpy.context.view_layer.update()
print("OBJECTS", len(bpy.context.scene.objects), "TRIANGLES", tris)

# ---------------------------------------------------------------- camera, sun, render
sc = bpy.context.scene
el = math.radians(ELEV)
fwd = Vector((math.cos(el)*math.sqrt(.5), math.cos(el)*math.sqrt(.5), -math.sin(el)))
right = Vector((1, -1, 0)).normalized()
upv = right.cross(fwd)
SUN = Vector((-.50, .30, .81)).normalized()            # towards the sun
ext = []
for o in sc.objects:
    for v in o.data.vertices:
        ext.append(v.co)
        if v.co.z > 1:
            ext.append(v.co - SUN * (v.co.z / SUN.z) * .75)   # leave room for the shadow
us, vs = [p.dot(right) for p in ext], [p.dot(upv) for p in ext]
scale = max(max(us) - min(us), (max(vs) - min(vs)) * W / H) * (1 + 2*MARGIN)
print("EXTENT", max(us)-min(us), max(vs)-min(vs), "px/mm", W/scale)
cu, cv = (max(us) + min(us)) / 2, (max(vs) + min(vs)) / 2
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
cam.data.type, cam.data.ortho_scale, cam.data.clip_end = "ORTHO", scale, 1000
cam.matrix_world = Matrix.Translation(right*cu + upv*cv - fwd*300) @ Matrix((right, upv, -fwd)).transposed().to_4x4()
sc.collection.objects.link(cam); sc.camera = cam
g = B("ground", 1); g.face([(-600, -600, 0), (600, -600, 0), (600, 600, 0), (-600, 600, 0)], "ground"); g.done()
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
sun.data.energy, sun.data.angle = math.pi, math.radians(14)
sun.rotation_euler = SUN.to_track_quat("Z", "Y").to_euler()
sc.collection.objects.link(sun)

sc.render.engine = "CYCLES"
sc.view_settings.view_transform = "Standard"
sc.cycles.samples, sc.cycles.use_adaptive_sampling, sc.cycles.use_denoising = args.samples, False, False
sc.cycles.max_bounces, sc.cycles.filter_width = 0, .01
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W*SS, H*SS, 100
try:
    pr = bpy.context.preferences.addons["cycles"].preferences
    pr.compute_device_type = "OPTIX"; pr.get_devices()
    for dv in pr.devices:
        dv.use = dv.type == "OPTIX"; print("DEVICE", dv.name, dv.type, dv.use)
    sc.cycles.device = "GPU"
except Exception as ex:
    print("CPU render:", ex)
vl = sc.view_layers[0]
vl.use_pass_z = vl.use_pass_normal = vl.use_pass_object_index = vl.use_pass_material_index = True
sc.use_nodes = True
nt = sc.node_tree; nt.nodes.clear()
rlay = nt.nodes.new("CompositorNodeRLayers"); fo = nt.nodes.new("CompositorNodeOutputFile")
fo.base_path = args.tmp
fo.format.file_format, fo.format.color_depth, fo.format.exr_codec = "OPEN_EXR", "32", "ZIP"
fo.file_slots.clear()
for sock in ("Image", "Depth", "Normal", "IndexOB", "IndexMA"):
    fo.file_slots.new("banao_" + sock + "_")
    nt.links.new(rlay.outputs[sock], fo.inputs[-1])
nt.links.new(rlay.outputs["Image"], nt.nodes.new("CompositorNodeComposite").inputs[0])
t0 = time.time()
bpy.ops.render.render()
print("RENDER SECONDS %.1f" % (time.time() - t0))


# ---------------------------------------------------------------- flat shading and ink, in numpy
def load(name, ch):
    path = os.path.join(args.tmp, "banao_%s_%04d.exr" % (name, sc.frame_current))
    im = bpy.data.images.load(path); im.colorspace_settings.name = "Non-Color"
    a = np.empty(W*SS*H*SS*4, np.float32); im.pixels.foreach_get(a)
    bpy.data.images.remove(im); os.remove(path)
    return a.reshape(H*SS, W*SS, 4)[..., :ch].copy()


def rgb(h):
    return np.array([int(h[i:i+2], 16) / 255 for i in (1, 3, 5)], np.float32)


t1 = time.time()
oid = np.rint(load("IndexOB", 1)[..., 0]).astype(np.int16)
mid_ = np.rint(load("IndexMA", 1)[..., 0]).astype(np.int16)
z = load("Depth", 1)[..., 0]
nrm = load("Normal", 3)
lit = load("Image", 2)

n = len(MATS) + 1
base = np.zeros((n, 3), np.float32); f_dark, f_pit, f_flat, f_gloss = (np.zeros(n, bool) for _ in range(4))
for m in MATS.values():
    base[m["i"]] = rgb(m["hex"]); f_dark[m["i"]], f_pit[m["i"]] = m["dark"], m["pit"]
    f_flat[m["i"]], f_gloss[m["i"]] = m["flat"], m["gloss"]

# soft shadow and occlusion
nl = nrm @ np.array(SUN, np.float32)
vis = np.where(nl > .12, np.clip(lit[..., 0] / np.maximum(nl, .12), 0, 1), 1)
occ = np.clip(lit[..., 1], 0, 1)
# three tones from the direction a face points: top, left, right
tone = nrm @ np.array((-.45, .08, .89), np.float32)
lvl = np.where(tone > .66, 0, np.where(tone > .2, 1, 2))
TONES = np.array([[1, 1, 1], [.885, .87, .85], [.755, .725, .70]], np.float32)
TONES_D = np.array([[1.48, 1.46, 1.42], [1.12, 1.12, 1.12], [.84, .84, .88]], np.float32)
mult = np.where(f_dark[mid_][..., None], TONES_D[lvl], TONES[lvl])
mult[f_flat[mid_]] = 1
half = Vector(-fwd) + SUN; half.normalize()
spec = nrm @ np.array(half, np.float32)
shade = (1 - (1 - vis)[..., None] * np.array([.20, .22, .22], np.float32)) * (1 - (1 - occ)[..., None] * np.array([.20, .23, .25], np.float32))
ground = mid_ == MATS["ground"]["i"]
g_alpha = np.clip((1 - vis) * .24 + (1 - occ) * .50 - .006, 0, 1)

# ink: where the object changes, where depth jumps, where a face turns sharply
pit = f_pit[mid_]
sil = np.zeros(z.shape, bool); obj = np.zeros_like(sil); crease = np.zeros_like(sil)
for ax in (0, 1):
    a = [slice(None)]*2; c = [slice(None)]*2
    a[ax], c[ax] = slice(0, -1), slice(1, None); a, c = tuple(a), tuple(c)
    diff = oid[a] != oid[c]
    gnd = (oid[a] == 1) | (oid[c] == 1)
    sil[a] |= diff & gnd; obj[a] |= diff & ~gnd
    turn = np.einsum("...i,...i", nrm[a], nrm[c]) < .80
    crease[a] |= turn & ~diff & ~pit[a] & ~pit[c]
    p, q, r = [slice(None)]*2, [slice(None)]*2, [slice(None)]*2
    p[ax], q[ax], r[ax] = slice(0, -2), slice(1, -1), slice(2, None); p, q, r = tuple(p), tuple(q), tuple(r)
    jump = np.abs(z[p] + z[r] - 2*z[q]) > .55
    obj[q] |= jump & ~pit[p] & ~pit[q] & ~pit[r] & (oid[p] == oid[r])


def grow(mask, rad):
    out = mask.copy(); k = int(math.ceil(rad)); Hh, Ww = mask.shape
    for dy in range(-k, k+1):
        for dx in range(-k, k+1):
            if 0 < dx*dx + dy*dy <= rad*rad:
                out[max(0, dy):Hh+min(0, dy), max(0, dx):Ww+min(0, dx)] |= \
                    mask[max(0, -dy):Hh+min(0, -dy), max(0, -dx):Ww+min(0, -dx)]
    return out


ink = grow(sil, SS*1.75) | grow(obj, SS*1.0) | grow(crease, SS*.62)
print("tris", tris, "ink px", int(ink.sum()))


def save(name, lamp):
    b = base.copy()
    img = b[mid_] * mult * shade
    if lamp:
        # lit lens: three warm bands, brightest in the middle
        lens = mid_ == MATS["lens"]["i"]
        face = nrm @ np.array(-fwd, np.float32)
        img[lens] = np.where(face[lens][:, None] > .86, rgb("#FFF1D6"), np.where(face[lens][:, None] > .55, rgb("#FF9A78"), rgb("#FF5A41")))
    else:
        lens = mid_ == MATS["lens"]["i"]
        img[lens & (spec > .965)] = rgb("#FFE9DF")
    alpha = np.where(ground, g_alpha, 1).astype(np.float32)
    img[ground] = rgb("#5B4630")
    img[ink] = rgb(INK); alpha[ink] = 1
    if lamp:
        yy, xx = np.mgrid[0:H*SS, 0:W*SS].astype(np.float32)
        k = W*SS / scale
        ex, ey = (LED.dot(right) - cu)*k + W*SS/2, (LED.dot(upv) - cv)*k + H*SS/2
        fl = LED.copy(); fl.z = BZ
        fx, fy = (fl.dot(right) - cu)*k + W*SS/2, (fl.dot(upv) - cv)*k + H*SS/2
        halo = np.exp(-((xx-ex)**2 + (yy-ey)**2) / (2*(5.2*k)**2)) * .62
        pool = np.exp(-(((xx-fx)**2 + ((yy-fy)/math.sin(el))**2) / (2*(8.5*k)**2))) * .5
        pool = np.where((oid == bb) | (z < 0), pool, pool * .35)
        dull = np.where(ink, .45, 1)
        lens_n = np.where(lens, 0, 1)
        t = (np.clip(pool, 0, 1) * dull * lens_n)[..., None]
        img = img*(1-t) + t*(img * np.array([1.12, .62, .52], np.float32) + np.array([.12, .02, 0], np.float32))
        t = (halo * dull * lens_n)[..., None]
        img = img*(1-t) + t*rgb("#FF7B5C")
        alpha = np.maximum(alpha, halo * .8)
    img = np.clip(img, 0, 1)
    pre = np.dstack([img * alpha[..., None], alpha]).astype(np.float32)
    small = pre.reshape(H, SS, W, SS, 4).mean((1, 3))
    small[..., :3] /= np.maximum(small[..., 3:], 1e-5)
    small[small[..., 3] < .004] = 0
    im = bpy.data.images.new(name, W, H, alpha=True)
    im.pixels.foreach_set(np.clip(small, 0, 1).astype(np.float32).ravel())
    im.filepath_raw, im.file_format = os.path.join(OUT, name), "PNG"
    sc.render.image_settings.compression = 100
    im.save()
    print("SAVED", name, os.path.getsize(im.filepath_raw)//1024, "KB")


save("scene.png", False)
save("scene-on.png", True)
print("INK SECONDS %.1f" % (time.time() - t1), "PART TRIANGLES", tris)
