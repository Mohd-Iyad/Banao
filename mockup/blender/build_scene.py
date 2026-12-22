"""Banao 3D style preview. Throwaway mockup, not production models.

  blender --background --factory-startup --python build_scene.py -- [--ss 3] [--samples 64] [--tmp DIR]
          [--out DIR] [--jobs base,burn,A0,A1,A2,A3,A4,A5] [--top]

Writes scene.png, scene-on.png, scene-burn.png, one overlay per analog pin (wire-A0.png ...) and knob.json.
The layout is the 2D wiring view (makeUno and friends in ../parts.js) seen from the side: positions are
those drawings' units, 10 to a 2.54 mm pin pitch. Heights are lower than real parts so that nothing on the
board hides the labels behind it. --top looks straight down, to compare with the 2D view.

Everything is generated here: no imported meshes, textures or images. Cycles renders plain data (material
id, object id, normal, depth, sun shadow, occlusion) and numpy turns that into flat three-tone colour with
ink outlines, like a browser post pass would.
Axes in mm: x = board length, y = towards the far edge, z = up. Origin = front-left corner of the board.
"""
import argparse, json, math, os, re, sys, tempfile, time
import bpy
import numpy as np
from mathutils import Matrix, Vector

ap = argparse.ArgumentParser()
ap.add_argument("--ss", type=int, default=3)
ap.add_argument("--samples", type=int, default=64)
ap.add_argument("--tmp", default=tempfile.gettempdir())
ap.add_argument("--out", default=os.path.dirname(os.path.abspath(__file__)))
ap.add_argument("--jobs", default="base,burn,A0,A1,A2,A3,A4,A5")
ap.add_argument("--top", action="store_true")
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
OUT = args.out
W, H, SS = 1600, 1500, args.ss
ELEV, TURN, MARGIN = 55.0, 20.0, 0.012     # camera: degrees above the table, degrees round to the left
if args.top:
    ELEV, TURN = 90.0, 0.0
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
material("bread", "#F4EAD6"); material("breadpit", "#5E564D", pit=True)
material("hole", "#0D111E", pit=True); material("cavity", "#2B3040")
material("print", "#4A5063", flat=True)
material("railred", "#AE231C", flat=True); material("railblue", "#1D5A86", flat=True)
material("w_red", "#BA3627"); material("w_black", "#2B3040", dark=True)
material("w_yellow", "#FBDC79"); material("w_green", "#21886E")
material("knob", "#4566B5"); material("knobring", "#324D92"); material("grip", "#6885CC", flat=True); material("inkline", INK, flat=True)
material("terminal", "#C99A5B"); material("rim", "#6B738B", flat=True); material("logo", "#FFFAF0", flat=True); material("seam", "#DDCEB0", flat=True); material("pointer", "#FFFAF0", flat=True)
material("resbody", "#E6CDA0"); material("brown", "#6B3D14"); material("gold", "#C99A2E")
material("lens", "#D2402F", gloss=True)
material("button", "#BA3627"); material("light_l", "#C9A25A"); material("light_on", "#7FA08F"); material("pingold", "#D6AC3E"); material("chipmark", "#847F86", flat=True)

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
HDR = TOP + 2.4                # header top
pcb = new_id()
# Every item below sits where the 2D drawing puts it (makeUno in parts.js, 10 units = 2.54 mm).
U = lambda x, y: (x*P/10, 53.34 - y*P/10)
outline = rrect(35.2, 26.7, 66.4, 52.9, 2.3)
drills = [U(74, 13), U(64, 196), U(259, 62), U(259, 164)]
cut_plate("board", [outline] + [arc(x, y, 1.17, 0, 345, 23) for x, y in drills], TOP, Matrix(),
          lambda n, c: "board" if n.z > .5 else "edge", pcb)

for x, y in drills:
    b = B("hole ring", pcb)
    b.grid([[(q[0], q[1], TOP + .035) for q in arc(x, y, rad, 0, 345, 23)] for rad in (1.73, 1.17)], "metal")
    b.done()

PINS = {}


def count(what):
    print("TRIANGLES so far,", what, sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == "MESH" for p in o.data.polygons))


def header(first_mil, names, y):
    xs = [first_mil*MIL + i*P for i in range(len(names))]
    b = B("header"); x0, x1 = xs[0] - P/2, xs[-1] + P/2
    b.prism([(x0, y-P/2), (x1, y-P/2), (x1, y+P/2), (x0, y+P/2)], TOP, HDR, "plastic", "open")
    b.pits(xs, [y], x0, x1, y-P/2, y+P/2, HDR, .92, 1.6, "plastic", "hole").done()
    m = B("socket rims", b.oid)
    for x in xs:
        for dx, dy, w, d in ((-.6, 0, .28, 1.48), (.6, 0, .28, 1.48), (0, -.6, .92, .28), (0, .6, .92, .28)):
            m.face([(px, py, HDR + .035) for px, py in rrect(x + dx, y + dy, w, d)], "rim")
    m.done()
    back = y > 26
    for x, n in zip(xs, names):
        PINS.setdefault(n, (x, y, HDR))
        t = n.strip()
        if back and t.strip("~").isdigit():
            label(t.strip("~"), x, U(0, 22.6)[1], TOP, 2.1, "silk", pcb, 0, bold=.025)
            if "~" in t:
                label("~", x, U(0, 30.4)[1], TOP, 2.3, "silk", pcb, 0, bold=.025)
        elif back:
            label(t, x, U(0, 18.6)[1], TOP, 2.0, "silk", pcb, 90, "RIGHT", bold=.025)
        else:
            label(t, x, U(0, 188.1)[1], TOP, 2.0, "silk", pcb, 90, "LEFT", bold=.025)


header(940, ["AREF", "GND  ", "13", "12", "~11", "~10", "~9", "8"], 50.8)
header(1800, ["7", "~6", "~5", "4", "~3", "2", "1", "0"], 50.8)
header(1200, ["IOREF", "RESET", "3V3", "5V", "GND", "GND ", "VIN"], 2.54)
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
uy, uz = 38.6, TOP
shell("usb", 0, 7, 14.75, [rrect(uy, uz + 3.3, 11.2, 6.6, .5),
      [(uy-4.2, uz+1), (uy+4.2, uz+1), (uy+4.2, uz+4.4), (uy+2.8, uz+6), (uy-2.8, uz+6), (uy-4.2, uz+4.4)]],
      "cavity", "metal", usb)
B("usb tongue").box(4.3, uy, uz + 2.3, 5.4, 5.2, 2, "silk").done()

jack = new_id()
jy = 12.45
shell("jack", 0, 6, 9.1, [rrect(jy, TOP + 4.25, 9.65, 8.5, .6), arc(jy, TOP + 4.4, 2.8, 0, 345, 23)],
      "hole", "plastic", jack)
B("jack body", jack).box(10.9, jy, TOP, 3.6, 9, 4.5, "plastic").done()
B("jack barrel", jack).tube([(9, jy, TOP + 4), (12.7, jy, TOP + 4)], 3.7, "plastic", 32).done()
B("jack pin").tube([(6, jy, TOP + 4.4), (.7, jy, TOP + 4.4)], .8, "metal", 14).done()

# main chip, 28 legs
cx, cy = U(186, 138)
legs = B("chip legs")
for i in range(14):
    x = U(131 + i*8.4, 0)[0]
    for sgn in (-1, 1):
        legs.box(x, cy + sgn*4.1, TOP + 1.6, 1.2, .8, .45, "metal")
        legs.box(x, cy + sgn*4.35, TOP, .8, .4, 1.7, "metal")
legs.done()
chip = new_id()
B("chip", chip).box(cx, cy, TOP + .7, 31.5, 7.6, 2.6, "plastic", inset=.35).done()
ct, xl = TOP + 3.3, cx - 15.4
decal([(xl, cy-1.2)] + [(xl + 1.2*math.cos(math.radians(a)), cy + 1.2*math.sin(math.radians(a))) for a in range(-75, 90, 15)] + [(xl, cy+1.2)], ct, "hole", chip)
decal(arc(*U(134, 143.6), .5, 0, 330, 11), ct, "chipmark", chip)


def flat_chip(x, y, w, h, n):
    lg = B("small legs")
    for i in range(n):
        o = (i - (n-1)/2) / n
        for dx, dy, a, d in ((o*w, -h/2-.4, .4, .9), (o*w, h/2+.4, .4, .9), (-w/2-.4, o*h, .9, .4), (w/2+.4, o*h, .9, .4)):
            lg.box(x+dx, y+dy, TOP, a, d, .35, "metal")
    lg.done()
    o = new_id()
    B("small chip", o).box(x, y, TOP + .2, w, h, 1.3, "plastic").done()
    decal(arc(*U(79.5, 66), .4, 0, 330, 11), TOP + 1.5, "chipmark", o)


flat_chip(*U(85, 58), 4.8, 6.1, 6)

# crystal can, standing upright on the drawing
o = new_id()
x, y = U(107.5, 134)
B("crystal foot", o).box(x, y, TOP, 4.1, 8.9, .5, "metal", r=2.04).done()
B("crystal", o).box(x, y, TOP + .5, 3.3, 8.1, 2.2, "metal", r=1.64).done()

# can capacitors, dark stripe towards the front
for x, y in (U(76, 139), U(76, 167)):
    o = new_id()
    B("cap foot", o).box(x, y, TOP, 6.35, 6.35, .9, "plastic", r=.76).done()
    B("cap", o).lathe(x, y, [(2.6, TOP+.9), (2.6, TOP+1.5), (2.7, TOP+1.8), (2.7, TOP+4.2), (2.45, TOP+4.5)], "metal").done(50)
    decal([(x + 2.3*math.cos(math.radians(t)), y + 2.3*math.sin(math.radians(t))) for t in range(206, 335, 8)], TOP + 4.5, "plastic", o)

# regulator, reset button, six-pin header
B("regulator tab").box(*U(73, 93.5), TOP, 6.6, 1.9, .6, "metal").done()
B("regulator").box(*U(73, 104.5), TOP, 7.6, 4.3, 1.8, "plastic", inset=.15).done()
b = B("regulator legs")
for i in (65, 73, 81):
    b.box(*U(i, 116), TOP, 1.0, 1.5, .5, "metal")
b.done()
x, y = U(25.5, 18.5)
B("button base").box(x, y, TOP, 4.8, 4.8, 2.8, "metal", r=.6).done()
B("button").lathe(x, y, [(1.45, TOP+2.8), (1.45, TOP+4.4), (1.25, TOP+4.6)], "button").done()
label("Reset", *U(38, 15.0), TOP, 2.0, "silk", pcb, 0, "LEFT", bold=.025)
B("isp base").box(*U(241.5, 95.5), TOP, 5.33, 7.87, 1.8, "plastic").done()
b = B("isp pins")
for i in range(3):
    for j in range(2):
        b.box(*U(236.4 + 10*j, 85.6 + 10*i), TOP + 1.8, .9, .9, 2.6, "pingold")
b.done()

# small surface parts, and the L and ON lights
for v in (77.5, 87.5, 97.5):
    B("passive").box(*U(106, v), TOP, 2.54, 1.32, .7, "metal").done()
    B("passive mid").box(*U(106, v), TOP, 1.32, 1.34, .85, "bread").done()
B("light ON").box(*U(226, 46), TOP, 2.54, 1.52, .8, "light_on").done()
for t, v in (("L", 46), ("TX", 58), ("RX", 70)):
    B("light " + t).box(*U(114, v), TOP, 2.54, 1.52, .8, "light_l").done()
    label(t, *U(123, v), TOP, 2.1, "silk", pcb, 0, "LEFT", bold=.025)
label("ON", *U(217, 46), TOP, 2.1, "silk", pcb, 0, "RIGHT", bold=.025)
logo(*U(172, 88), TOP, 18.8, "logo", pcb)

# ---------------------------------------------------------------- half-size breadboard
count("board")
(BX, BY), BZ = U(-25 + 165, 280 + 115), 8.5
bb = new_id()
col = lambda i: BX + (i - 15.5) * P
ROW = {r: BY + v * P for r, v in zip("abcdefghij", (-5.5, -4.5, -3.5, -2.5, -1.5, 1.5, 2.5, 3.5, 4.5, 5.5))}
RAIL = {"+": BY + 9.5*P, "-": BY + 8.5*P, "-2": BY - 8.5*P, "+2": BY - 9.5*P}
b = B("breadboard", bb)
hw, hd, cr, gr = 41.9, 29.2, 1.2, 1.27
poly = rrect(BX, BY, 2*hw, 2*hd, cr)
b.prism(poly, 0, BZ, "bread", "open")
cxs = [col(i) for i in range(1, 31)]
bands = [(BY-hd+cr, BY-6.5*P, cxs, [RAIL["-2"], RAIL["+2"]]), (BY-6.5*P, BY-gr, cxs, [ROW[r] for r in "abcde"]),
         (BY+gr, BY+6.5*P, cxs, [ROW[r] for r in "fghij"]), (BY+6.5*P, BY+hd-cr, cxs, [RAIL["-"], RAIL["+"]])]
x0, x1 = BX - hw + cr, BX + hw - cr
for y0, y1, xs, ys in bands:
    b.pits(xs, ys, x0, x1, y0, y1, BZ, 1.12, 2.2, "bread", "breadpit")
# rounded margins, and the centre groove
b.face([(x, y, BZ) for x, y in poly if x >= x1 - 1e-6], "bread")
b.face([(x, y, BZ) for x, y in poly if x <= x0 + 1e-6], "bread")
for s in (-1, 1):
    ya, yb = BY + s*(hd-cr), BY + s*hd
    b.face([(x0, min(ya, yb), BZ), (x1, min(ya, yb), BZ), (x1, max(ya, yb), BZ), (x0, max(ya, yb), BZ)], "bread")
b.face([(x0, BY-gr, BZ-2), (x1, BY-gr, BZ-2), (x1, BY+gr, BZ-2), (x0, BY+gr, BZ-2)], "bread")
b.face([(x0, BY+gr, BZ-2), (x1, BY+gr, BZ-2), (x1, BY+gr, BZ), (x0, BY+gr, BZ)], "bread")
b.face([(x0, BY-gr, BZ), (x1, BY-gr, BZ), (x1, BY-gr, BZ-2), (x0, BY-gr, BZ-2)], "bread")
b.face([(x0, BY-gr, BZ), (x0, BY-gr, BZ-2), (x0, BY+gr, BZ-2), (x0, BY+gr, BZ)], "bread")
b.face([(x1, BY-gr, BZ-2), (x1, BY-gr, BZ), (x1, BY+gr, BZ), (x1, BY+gr, BZ-2)], "bread")
b.done()
for y, m, t in ((10.3, "railred", .2), (7.68, "railblue", .2), (-7.7, "railblue", .2), (-10.3, "railred", .2), (7.13, "seam", .13), (-7.21, "seam", .13)):
    ly, lx = BY + y*P, 37.85 if t > .15 else hw - .2
    decal([(BX-lx, ly-t), (BX+lx, ly-t), (BX+lx, ly+t), (BX-lx, ly+t)], BZ, m, bb)
for r in ROW:
    for x in (col(1) - 1.1*P, col(30) + 1.1*P):
        label(r, x, ROW[r], BZ, 1.9, "print", bb)
for i in (1, 5, 10, 15, 20, 25, 30):
    label(str(i), col(i), BY - 6.48*P, BZ, 1.9, "print", bb)
    label(str(i), col(i), BY + 6.46*P, BZ, 1.9, "print", bb)
for k, m in (("+", "railred"), ("-", "railblue"), ("+2", "railred"), ("-2", "railblue")):
    for x in (col(1) - 1.1*P, col(30) + 1.1*P):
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


# potentiometer: legs in i4 (5V), i6 (signal), i8 (ground), round body towards row a
px, py = col(6), ROW["i"] - 12.7
pot = new_id()
B("pot terminal").box(px, ROW["i"] - 6.35, BZ + 1.2, 13.7, 5.1, 1.6, "terminal", r=.7).done()
B("pot body", pot).lathe(px, py, [(8.38, BZ), (8.38, BZ+5.4), (8.1, BZ+5.8)], "metal", 48).done(50)
pt = BZ + 5.8
for i in range(11):      # travel marks, 270 degrees round, open towards the legs
    a = math.radians(-90 - 135 + 27*i)
    d, n = Vector((math.cos(a), math.sin(a))), Vector((-math.sin(a), math.cos(a)))
    decal([tuple(Vector((px, py)) + d*q + n*t) for q, t in ((6.6 if i % 5 else 6.4, -.17), (7.5, -.17), (7.5, .17), (6.6 if i % 5 else 6.4, .17))], pt, "inkline", pot)
knob, kz, KR = new_id(), BZ + 5.8, 5.55
KTOP = kz + 7
B("knob", knob).lathe(px, py, [(5.7, kz+.02), (5.7, KTOP-.3), (KR, KTOP)], "knobring", 48).done(50)
decal(arc(px, py, 4.16, 0, 352, 44), KTOP, "inkline", knob)
decal(arc(px, py, 3.96, 0, 352, 44), KTOP + .03, "knob", knob)
for i in range(12):
    a = math.radians(15 + 30*i)
    d, n = Vector((math.cos(a), math.sin(a))), Vector((-math.sin(a), math.cos(a)))
    decal([tuple(Vector((px, py)) + d*q + n*t) for q, t in ((4.6, -.2), (5.3, -.2), (5.3, .2), (4.6, .2))], KTOP, "grip", knob)
KNOB = dict(c=Vector((px, py, KTOP)), radius=21*P/10, inner=6/21, width=4/21)      # the mark the page draws
for c in (4, 6, 8):
    lead(bend((col(c), ROW["i"] - 5.3, BZ + 3), (col(c), ROW["i"], BZ + 3), (col(c), ROW["i"], BZ - 2)), .4)
    B("pot rivet").lathe(col(c), ROW["i"] - 5.3, [(.56, BZ+2.8), (.56, BZ+3.35)], "metal", 14).done()

# 220 ohm resistor, h15 to h20: red red brown gold
rz, ry = BZ + 2.7, ROW["h"]
xa, xb = col(15), col(20)
mid = (xa + xb) / 2
before = set(bpy.data.objects)
lead(bend((mid, ry, rz), (xa, ry, rz), (xa, ry, BZ - 2)), .33)
lead(bend((mid, ry, rz), (xb, ry, rz), (xb, ry, BZ - 2)), .33)
prof = [(-3.81, .6), (-3.65, 1.4), (-3.2, 1.9), (-2.8, 1.98), (-1.88, 1.98), (-1.6, 1.8), (-1.17, 1.63), (-.3, 1.63), (.25, 1.63), (1.12, 1.63),
        (1.6, 1.8), (2.13, 1.98), (3.05, 1.98), (3.2, 1.9), (3.65, 1.4), (3.81, .6)]
bm = ["resbody"]*3 + ["w_red"] + ["resbody"]*2 + ["w_red"] + ["resbody"] + ["brown"] + ["resbody"]*2 + ["gold"] + ["resbody"]*3
B("resistor").tube([(mid + x, ry, rz) for x, _ in prof], [r for _, r in prof], bm, 24).done(60)
RESISTOR = [o for o in bpy.data.objects if o not in before]

# red LED: cathode g19, anode g20, lying back on its legs with the dome towards row a, as drawn
lx, ly, lz = (col(19) + col(20)) / 2, ROW["g"], BZ + 4.6
for c in (19, 20):
    lead(bend((col(c), ly - 6, lz), (col(c), ly, lz), (col(c), ly, BZ - 2)), .33)
R = 2.8
prof = [(3.4, 5.6), (3.4, 7.3), (R, 7.3), (R, 10.9)] + [
    (R*math.cos(math.radians(t)), 10.9 + R*math.sin(math.radians(t))) for t in range(10, 90, 10)] + [(.03, 10.9 + R)]
b = B("led"); b.face([(3.4*math.cos(t*math.pi/16), -3.4*math.sin(t*math.pi/16), 5.6) for t in range(32)], "lens")
ob = b.lathe(0, 0, prof, "lens", 32).done(50)
ob.data.transform(Matrix.Translation((lx, ly, lz)) @ Matrix.Rotation(math.pi/2, 4, "X"))
LED = Vector((lx, ly - 10, lz))

# ---------------------------------------------------------------- wires
count("+ parts")
PATHS = {}


def wire(name, a, b, colour, rise, lean=(0, 0), lean_end=None, rise_end=None):
    """Arc between two holes: a sleeve at each end and a metal pin inside the hole."""
    a, b = Vector(a), Vector(b)
    before = set(bpy.data.objects)
    oid, up = new_id(), Vector((0, 0, 1))
    ba, bz = (1.3 if p.z < 6 else 2.6 for p in (a, b))      # short at the board, so its labels show
    s, e = a + up*(ba+.4), b + up*(bz+.4)
    c1 = s + up*(rise + max(0, e.z - s.z)) + Vector((*lean, 0))
    c2 = e + up*((rise_end or rise) + max(0, s.z - e.z)) + Vector((*(lean_end or lean), 0))
    N = 48
    pts = [(1-t)**3*s + 3*t*(1-t)**2*c1 + 3*t*t*(1-t)*c2 + t**3*e for t in (i/N for i in range(N+1))]
    PATHS[name] = pts
    B("wire", oid).tube([s - up*.5] + pts + [e - up*.5], .92, colour, 14).done()
    for p, boot in ((a, ba), (b, bz)):
        B("sleeve", oid).lathe(p.x, p.y, [(.95, p.z+.2), (1.2, p.z+.45), (1.2, p.z+boot-.2), (1.0, p.z+boot+.4)], colour, 20).done(50)
        B("pin").tube([p + up*.6, p - up*1.6], .34, "metal", 8).done()
    return [o for o in bpy.data.objects if o not in before]


at = lambda c, r: (col(c), ROW[r], BZ)
wire("5V", PINS["5V"], at(4, "j"), "w_red", 1, (0, -12), (0, 0), 12)
wire("GND1", PINS["GND"], at(8, "j"), "w_black", 1, (0, -12), (0, 0), 9)
wire("GND2", PINS["GND "], at(19, "j"), "w_black", 1, (0, -12), (0, 0), 9)
wire("D9", PINS["~9"], at(15, "j"), "w_green", 20, (36, 8), (46, 0), 24)     # round the right side, as in the 2D view
SHORT = wire("short", at(15, "h"), at(20, "h"), "w_green", 4)      # the mistake in the burned-out scene
YELLOW = {}
for i in range(6):
    YELLOW["A%d" % i] = wire("A%d" % i, PINS["A%d" % i], at(6, "j"), "w_yellow", 4, (0, -11), (0, 0), 16)
for g in [SHORT] + list(YELLOW.values()):
    for o in g:
        o.hide_render = True
for a in PATHS:       # wires must not run through each other
    for c in PATHS:
        if a < c and not (a[0] == "A" and c[0] == "A") and "short" not in (a, c):
            gap = min((p - q).length for p in PATHS[a][3:-3] for q in PATHS[c][3:-3])
            if gap < 2.1:
                print("WIRES TOUCH", a, c, round(gap, 2))

tris = sum(len(p.vertices) - 2 for o in bpy.context.scene.objects if o.type == "MESH" and not o.hide_render for p in o.data.polygons)
bpy.context.view_layer.update()
print("OBJECTS", len(bpy.context.scene.objects), "TRIANGLES", tris)

# ---------------------------------------------------------------- camera, sun, render
sc = bpy.context.scene
el, az = math.radians(ELEV), math.radians(TURN)
fwd = Vector((math.cos(el)*math.sin(az), math.cos(el)*math.cos(az), -math.sin(el)))
right = Vector((math.cos(az), -math.sin(az), 0))
swing = Matrix.Rotation(math.radians(45 - TURN), 3, "Z")     # the light keeps its place relative to the viewer
upv = right.cross(fwd)
SUN = swing @ Vector((-.50, .30, .81)).normalized()            # towards the sun
ext = []
for o in sc.objects:
    for v in o.data.vertices:
        ext.append(v.co)
        if v.co.z < 14:      # leave room for the soft contact shadow
            ext += [Vector((v.co.x + dx, v.co.y + dy, 0)) for dx, dy in ((8, 0), (-8, 0), (0, 8), (0, -8))]
        if v.co.z > 1:
            ext.append(v.co - SUN * (v.co.z / SUN.z) * 1.15)   # leave room for the shadow
us, vs = [p.dot(right) for p in ext], [p.dot(upv) for p in ext]
scale = max(max(us) - min(us), (max(vs) - min(vs)) * W / H) * (1 + 2*MARGIN)
print("EXTENT", max(us)-min(us), max(vs)-min(vs), "px/mm", W/scale)
cu, cv = (max(us) + min(us)) / 2, (max(vs) + min(vs)) / 2


def pixel(p):
    """Where a point lands in the picture, from its top left corner."""
    k = W / scale
    return [round(W/2 + (p.dot(right) - cu)*k, 1), round(H/2 - (p.dot(upv) - cv)*k, 1)]


mark = dict(c=pixel(KNOB["c"]), up=pixel(KNOB["c"] + Vector((0, KNOB["radius"], 0))),
            right=pixel(KNOB["c"] + Vector((KNOB["radius"], 0, 0))), inner=round(KNOB["inner"], 3), width=round(KNOB["width"], 3))
with open(os.path.join(OUT, "knob.json"), "w") as f:
    json.dump(mark, f)
print("KNOB", json.dumps(mark))
if args.top:        # item boxes in the 2D drawing's units, for checking against parts.js
    boxes = []
    for o in sc.objects:
        v = [o.matrix_world @ q.co for q in o.data.vertices]
        bx, by = [q.x/P*10 for q in v], [(53.34 - q.y)/P*10 for q in v]
        boxes.append([o.name, round(min(bx), 1), round(min(by), 1), round(max(bx)-min(bx), 1), round(max(by)-min(by), 1)])
    json.dump(boxes, open(os.path.join(OUT, "boxes.json"), "w"))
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

# ---------------------------------------------------------------- flat shading and ink, in numpy
def load(name, ch):
    path = os.path.join(args.tmp, "banao_%s_%04d.exr" % (name, sc.frame_current))
    im = bpy.data.images.load(path); im.colorspace_settings.name = "Non-Color"
    a = np.empty(W*SS*H*SS*4, np.float32); im.pixels.foreach_get(a)
    bpy.data.images.remove(im); os.remove(path)
    return a.reshape(H*SS, W*SS, 4)[..., :ch].copy()


def rgb(h):
    return np.array([int(h[i:i+2], 16) / 255 for i in (1, 3, 5)], np.float32)


n = len(MATS) + 1
base = np.zeros((n, 3), np.float32); f_dark, f_pit, f_flat = (np.zeros(n, bool) for _ in range(3))
for m in MATS.values():
    base[m["i"]] = rgb(m["hex"]); f_dark[m["i"]], f_pit[m["i"]], f_flat[m["i"]] = m["dark"], m["pit"], m["flat"]
TONES = np.array([[1, 1, 1], [.885, .87, .85], [.755, .725, .70]], np.float32)
TONES_D = np.array([[1.48, 1.46, 1.42], [1.12, 1.12, 1.12], [.84, .84, .88]], np.float32)
TONE_L = np.array(swing @ Vector((-.45, .08, .89)), np.float32)
GROUND = rgb("#5B4630")


def grow(mask, rad):
    out = mask.copy(); k = int(math.ceil(rad)); Hh, Ww = mask.shape
    for dy in range(-k, k+1):
        for dx in range(-k, k+1):
            if 0 < dx*dx + dy*dy <= rad*rad:
                out[max(0, dy):Hh+min(0, dy), max(0, dx):Ww+min(0, dx)] |= \
                    mask[max(0, -dy):Hh+min(0, -dy), max(0, -dx):Ww+min(0, -dx)]
    return out


def render():
    """Render the visible objects; return the data the shading needs."""
    t0 = time.time()
    bpy.ops.render.render()
    print("RENDER SECONDS %.1f" % (time.time() - t0))
    oid = np.rint(load("IndexOB", 1)[..., 0]).astype(np.int16)
    mat = np.rint(load("IndexMA", 1)[..., 0]).astype(np.int16)
    z = load("Depth", 1)[..., 0]
    nrm = load("Normal", 3)
    lit = load("Image", 2)
    # soft shadow and occlusion
    nl = nrm @ np.array(SUN, np.float32)
    vis = np.where(nl > .12, np.clip(lit[..., 0] / np.maximum(nl, .12), 0, 1), 1)
    occ = np.clip(lit[..., 1], 0, 1)
    del lit, nl
    # three tones from the direction a face points: top, left, right
    tone = nrm @ TONE_L
    lvl = np.where(tone > .66, 0, np.where(tone > .2, 1, 2))
    img = np.where(f_dark[mat][..., None], TONES_D[lvl], TONES[lvl])
    img[f_flat[mat]] = 1
    img *= base[mat]
    shade = (1 - (1 - vis)[..., None] * np.array([.20, .22, .22], np.float32)) * (1 - (1 - occ)[..., None] * np.array([.20, .23, .25], np.float32))
    img *= shade
    ground = mat == MATS["ground"]["i"]
    alpha = np.where(ground, np.clip((1 - vis) * .24 + (1 - occ) * .50 - .006, 0, 1), 1).astype(np.float32)
    img[ground] = GROUND
    # ink: where the object changes, where depth jumps, where a face turns sharply
    pit = f_pit[mat]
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
    ink = grow(sil, SS*1.75) | grow(obj, SS*1.0) | grow(crease, SS*.62)
    lens = mat == MATS["lens"]["i"]
    return dict(oid=oid, mat=mat, img=img, alpha=alpha, shade=shade, ink=ink, lens=lens, lens_n=nrm[lens])


def shade(d, led):
    """Finished picture at output size: premultiplied RGBA, bottom row first. led = off, on or burned."""
    img, alpha, ink, lens = d["img"].copy(), d["alpha"].copy(), d["ink"], d["lens"]
    ln = d["lens_n"]
    yy, xx = np.mgrid[0:H*SS, 0:W*SS].astype(np.float32)
    k = W*SS / scale
    ex, ey = (LED.dot(right) - cu)*k + W*SS/2, (LED.dot(upv) - cv)*k + H*SS/2
    fl = LED.copy(); fl.z = BZ
    fx, fy = (fl.dot(right) - cu)*k + W*SS/2, (fl.dot(upv) - cv)*k + H*SS/2
    if led == "on":       # lit lens: three warm bands, brightest in the middle
        face = (ln @ np.array(-fwd, np.float32))[:, None]
        img[lens] = np.where(face > .9, rgb("#FFF1D6"), np.where(face > .55, rgb("#FF9A78"), rgb("#FF5A41")))
    elif led == "off":
        half = Vector(-fwd) + SUN; half.normalize()
        img[lens] = np.where((ln @ np.array(half, np.float32) > .955)[:, None], rgb("#FFE9DF"), img[lens])
    else:                 # burned: grey plastic with soot blotches
        t = (ln @ TONE_L)[:, None]
        img[lens] = rgb("#56555B") * np.where(t > .66, 1.12, np.where(t > .2, .92, .74)) * d["shade"][lens]
        soot = np.sin(5.2*ln[:, 0] + 1.1) * np.sin(4.6*ln[:, 2] + 2.2*ln[:, 1] + .4) + .35*np.sin(13*ln[:, 0] - 9*ln[:, 2])
        img[lens] = np.where((soot > .28)[:, None], rgb("#232127"), img[lens])
    img[ink] = rgb(INK); alpha[ink] = 1
    if led != "off":
        spot = np.exp(-(((xx-fx)**2 + ((yy-fy)/math.sin(el))**2) / (2*(8.5*k if led == "on" else 4.6*k)**2)))
        spot = np.where(d["oid"] == bb, spot, spot * .35) * np.where(ink, .45, 1) * ~lens
        if led == "on":
            t = (spot * .5)[..., None]
            img = img*(1-t) + t*(img * np.array([1.12, .62, .52], np.float32) + np.array([.12, .02, 0], np.float32))
            halo = np.exp(-((xx-ex)**2 + (yy-ey)**2) / (2*(5.2*k)**2)) * .62
            t = (halo * np.where(ink, .45, 1) * ~lens)[..., None]
            img = img*(1-t) + t*rgb("#FF7B5C")
            alpha = np.maximum(alpha, halo * .8)
        else:             # scorch on the breadboard
            t = (spot * .5)[..., None]
            img = img*(1-t) + t*rgb("#3A2E28")
    img = np.clip(img, 0, 1)
    pre = np.dstack([img * alpha[..., None], alpha]).astype(np.float32)
    return pre.reshape(H, SS, W, SS, 4).mean((1, 3))


def save(name, pre):
    out = pre.copy()
    out[..., :3] /= np.maximum(out[..., 3:], 1e-5)
    out[out[..., 3] < .004] = 0
    im = bpy.data.images.new(name, W, H, alpha=True)
    im.pixels.foreach_set(np.clip(out, 0, 1).astype(np.float32).ravel())
    im.filepath_raw, im.file_format = os.path.join(OUT, name), "PNG"
    sc.render.image_settings.compression = 100
    im.save()
    bpy.data.images.remove(im)
    print("SAVED", name, os.path.getsize(os.path.join(OUT, name))//1024, "KB")


def overlay(name, a, plain, b, wired):
    """Only what the wire changes: its own pixels, and a thin dark layer where it casts shadow."""
    moved = ((a["oid"] != b["oid"]) | (a["ink"] != b["ink"])).reshape(H, SS, W, SS).any((1, 3))
    a0, a1 = plain[..., 3], wired[..., 3]
    out = np.zeros_like(plain)
    # shadow, laid over whatever is already there
    dark = np.where((a0 > .999)[..., None], rgb("#1C1410"), GROUND)
    drop = (plain[..., :3] - wired[..., :3]).mean(-1) / np.maximum(plain[..., :3].mean(-1) - rgb("#1C1410").mean(), .08)
    al = np.where(a0 > .999, drop, (a1 - a0) / np.maximum(1 - a0, .001))
    al = np.where(al < .014, 0, np.clip(al, 0, 1))
    al = np.round(al * 100) / 100
    out[..., :3], out[..., 3] = dark * al[..., None], al
    # the wire itself, and lines it changes
    al = np.where(a0 > .98, 1, np.clip((a1 - a0) / np.maximum(1 - a0, .02), 0, 1))
    col_ = np.clip(wired[..., :3] - (1 - al)[..., None] * plain[..., :3], 0, al[..., None])
    out[moved] = np.dstack([col_, al])[moved]
    save("wire-%s.png" % name, out)
    changed = (a["oid"] != b["oid"])
    hit = {w: int((changed & (a["mat"] == MATS[w]["i"])).sum()) for w in ("logo", "lens", "knob", "knobring", "light_on", "light_l")}
    print("COVERS", name, {w: v for w, v in hit.items() if v} or "nothing important")


def show(objs, on):
    for o in objs:
        o.hide_render = not on


jobs = args.jobs.split(",")
plain_d = render()
plain = shade(plain_d, "off")
if "base" in jobs:
    save("scene.png", plain)
    save("scene-on.png", shade(plain_d, "on"))
for k in ("img", "alpha", "shade"):
    del plain_d[k]
if "burn" in jobs:
    show(RESISTOR, False); show(SHORT, True)
    save("scene-burn.png", shade(render(), "burned"))
    show(RESISTOR, True); show(SHORT, False)
for pin, objs in YELLOW.items():
    if pin in jobs:
        show(objs, True)
        d = render()
        overlay(pin, plain_d, plain, d, shade(d, "off"))
        show(objs, False)
print("DONE")
