import json, os, cv2, datetime
D = (__import__("os").environ["D20_REPO"] + "/asset-library/characters/thalbern-opus/"); tri = {}; 
import struct
def info(f):
    b = open(D + f, "rb").read(); n = struct.unpack("<I", b[12:16])[0]; g = json.loads(b[20:20 + n]); return sum(g["accessors"][p["indices"]]["count"] for m in g["meshes"] for p in m["primitives"]) // 3, round(len(b) / 1048576, 2), len(g["skins"][0]["joints"]), [a["name"] for a in g["animations"]]
L = [(f, *info(f)) for f in ("lod0.glb", "lod1.glb", "lod2.glb")]; clips = L[0][4]; lands = {"Swing": .4, "Shoot": 1.5}
fig = {"id": "thalbern-opus", "name": "Thalbern (Opus 5.6)", "role": "Veteran ranger", "cast": [], "party": True, "height": 1.82, "front": "front.webp", "thumb": "thumb.webp", "source": {"generator": "Sculpted, painted and rigged by Claude Opus 5.6 from Codex reference pictures", "triangles": L[0][1], "cost": 0, "made": "2026-12-21", "built": "2026-12-21"}, "rig": {"bones": L[0][3], "weights": "authored"}, "clips": clips, "motion": {"idle": "Idle", "walk": "Walk", "gaits": {"walk": {"clip": "Walk", "speed": .88}}, "moves": {"melee": "Swing", "ranged": "Shoot"}, "lands": lands}, "lods": [{"file": f, "triangles": t, "megabytes": m, "texture": x} for (f, t, m, _, _), x in zip(L, (4096, 2048, 512))], "compareLabel": "Opus 5.6"}
json.dump(fig, open(D + "figure.json", "w"), indent=2); open(D + "figure.json", "a").write("\n")
json.dump({"id": "thalbern-opus", "name": "Thalbern (Opus 5.6)", "role": "Veteran ranger", "cast": [], "party": True, "height": 1.82, "trialOf": "thalbern-hand-sculpt", "customBuild": "build/README.md", "card": {"front": "/stage/fixtures/the-midnight-summons/thalbern-front.webp", "back": "/stage/fixtures/the-midnight-summons/thalbern-back.webp"}}, open(D + "character.json", "w"), indent=2); open(D + "character.json", "a").write("\n")
if not os.path.exists(D + "front.webp"):
    im = cv2.imread(os.path.expanduser("~/Desktop/d20-asset-library/thalbern-opus/refs/body-front.png")); cv2.imwrite(D + "front.webp", im, [cv2.IMWRITE_WEBP_QUALITY, 82]); cv2.imwrite(D + "thumb.webp", cv2.resize(im, (400, 600), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 80])
print(L)
