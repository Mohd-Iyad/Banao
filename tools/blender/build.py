"""Blender side of build.mjs: turns layout.json into one shape file per part."""
import json, os, sys
import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import boards, gadgets, gear, kit, modules, more, small      # noqa: E402

work, font, *types = sys.argv[sys.argv.index("--") + 1:]
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
data = json.load(open(os.path.join(work, "layout.json"), encoding="utf8"))
kit.load_palette(data["palette"]); kit.load_font(font)
makers = {**boards.PARTS, **small.PARTS, **modules.PARTS, **more.PARTS, **gadgets.PARTS, **gear.PARTS}
for t in types:
    m = kit.Model(t, data["parts"][t])
    makers[t](m, data)
    m.save(os.path.join(work, t + ".json"))
