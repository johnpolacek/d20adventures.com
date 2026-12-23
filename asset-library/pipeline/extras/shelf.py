# Writes figure.json and character.json from the three packed levels and the "about" in person.json. py shelf.py <figure folder>
import json, os, struct, sys

D = sys.argv[1].rstrip("/") + "/"
C = json.load(open(os.environ["PERSON"]))
A = C["about"]


def info(f):
    b = open(D + f, "rb").read()
    n = struct.unpack("<I", b[12:16])[0]
    g = json.loads(b[20 : 20 + n])
    return (
        sum(g["accessors"][p["indices"]]["count"] for m in g["meshes"] for p in m["primitives"]) // 3,
        round(len(b) / 1e6, 2),
        len(g["skins"][0]["joints"]),
        [a["name"] for a in g["animations"]],
    )


L = [(f, *info(f)) for f in ("lod0.glb", "lod1.glb", "lod2.glb")]
who = {"id": A["id"], "name": A["name"], "role": A["role"], "cast": A.get("cast", []), "party": False, "height": C["height"] / 1000}
out = lambda n, d: (json.dump(d, open(D + n, "w"), indent=2, ensure_ascii=False), open(D + n, "a").write("\n"))
speed = A.get("speed", {})
out(
    "figure.json",
    {
        **who,
        "front": "front.webp",
        "thumb": "thumb.webp",
        "source": {
            "generator": A.get("generator", "Shaped, painted and rigged by Claude Opus 5.6 from Codex pictures"),
            "triangles": L[0][1],
            "cost": 0,
            "made": A["made"],
            "built": A.get("built", A["made"]),
        },
        "rig": {"bones": L[0][3], "weights": "authored"},
        "clips": L[0][4],
        "motion": {
            "idle": "Idle",
            "walk": "Walk",
            "hit": "Hit",
            "fall": "Fall",
            "gaits": {"walk": {"clip": "Walk", "speed": speed.get("walk", 0.79)}, "run": {"clip": "Run", "speed": speed.get("run", 5.18)}},
            **A.get("motion", {}),
        },
        "lods": [{"file": f, "triangles": t, "megabytes": m, "texture": x} for (f, t, m, _, _), x in zip(L, (4096, 2048, 512))],
    },
)
out("character.json", {**who, "customBuild": "build/README.md", "card": {n: f"/asset-library/characters/{A['id']}/{n}.webp" for n in ("front", "back")}})
print(L)
