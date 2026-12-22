# Everything into one GLB at full weight: skeleton, skins, materials, textures. Metres, Y up, facing +Z.
import json, struct, sys, os, cv2, numpy as np
S = (__import__("os").environ["THALBERN_WORK"] + "/"); OUT = sys.argv[1]; LOD = int(os.environ.get("LOD", 0)); SIZE = [4096, 2048, 1024][LOD]; Q = [0, -4, -10][LOD]; B = json.load(open(S + "bones.json")); names, par, pos = B["names"], B["parent"], np.array(B["pos"])
blob = bytearray(); views, accs, images, textures, mats, meshes, nodes = [], [], [], [], [], [], []
def view(b, target=None):
    while len(blob) % 4: blob.append(0)
    v = {"buffer": 0, "byteOffset": len(blob), "byteLength": len(b)}; blob.extend(b); views.append({**v, **({"target": target} if target else {})}); return len(views) - 1
def acc(a, kind, target=34962):
    a = np.ascontiguousarray(a); c = {"float32": 5126, "uint8": 5121, "uint32": 5125}[a.dtype.name]; d = {"bufferView": view(a.tobytes(), target), "componentType": c, "count": len(a), "type": kind}
    if kind == "VEC3" and c == 5126 or kind == "SCALAR": d["min"], d["max"] = np.atleast_1d(a.min(0)).tolist(), np.atleast_1d(a.max(0)).tolist()
    accs.append(d); return len(accs) - 1
def tex(img, q=92, normal=False):
    if LOD: k = [1, .5, .125][LOD]; w = max(int(img.shape[1] * k), min(256, img.shape[1])); img = cv2.resize(img, (w, int(round(img.shape[0] * w / img.shape[1]))), interpolation=cv2.INTER_AREA)
    if normal and LOD: q3 = img[..., :3] / 127.5 - 1.; img = ((q3 / np.linalg.norm(q3, axis=-1, keepdims=True) * .5 + .5) * 255 + .5).clip(0, 255).astype(np.uint8)
    q = q + Q
    ok, b = cv2.imencode(".webp", img, [cv2.IMWRITE_WEBP_QUALITY, q]); images.append({"bufferView": view(b.tobytes()), "mimeType": "image/webp"}); textures.append({"sampler": 0, "extensions": {"EXT_texture_webp": {"source": len(images) - 1}}}); return len(textures) - 1
def grade(a, gain, deep=1.15):      # toward the card: darker leather and wool, the marks kept
    q = a.astype(np.float32) / 255; l = q.max(-1, keepdims=True); return (q * gain * (np.maximum(l, .02) / .45) ** (deep - 1) * 255).clip(0, 255).astype(np.uint8)
def gearcol():      # the neck is skin and keeps the face's own tone
    e = np.load(S + "extras.npz"); u = e["uv"][e["part"] == list(e["names"]).index("neck")]; a = rd("extras-colour", 1); g = grade(a, .74); h, w = a.shape[:2]; x0, x1, y0, y1 = int(u[:, 0].min() * w) - 2, int(u[:, 0].max() * w) + 3, int((1 - u[:, 1].max()) * h) - 2, int((1 - u[:, 1].min()) * h) + 3; q = a[y0:y1, x0:x1].astype(np.float32); skin = np.clip((np.abs(q[..., 0] - q[..., 2]) - 14) / 22, 0, 1)[..., None]; g[y0:y1, x0:x1] = (q * skin + q * .6 * (1 - skin)).astype(g.dtype)
    u = e["uv"][e["part"] == list(e["names"]).index("quiver")]; x0, x1, y0, y1 = int(u[:, 0].min() * w), int(u[:, 0].max() * w) + 1, int((1 - u[:, 1].max()) * h), int((1 - u[:, 1].min()) * h) + 1      # the plate's grey ground, left in the nocks and past the feathers' ends
    q = g[y0:y1, x0:x1].astype(np.float32); s = cv2.GaussianBlur(q, (0, 0), 1.2); grey = np.clip((s[..., 0] - s[..., 2] + 8) / 8, 0, 1) * np.clip((s.mean(-1) - 60) / 25, 0, 1); grey = cv2.GaussianBlur(cv2.dilate(grey, np.ones((5, 5), np.uint8)), (0, 0), 1)[..., None]; print("grey ground painted over: %.3f of the quiver's sheet" % grey.mean()); g[y0:y1, x0:x1] = (q * (1 - grey) + (np.array([34, 44, 56.]) * (.7 + .3 * s.mean(-1, keepdims=True) / 128)) * grey).clip(0, 255).astype(g.dtype); return g
rd = lambda n, f=-1: cv2.imread(S + n + ".png", f)
def orm(rough=None, rm=None, metal=0):
    if rm is not None: return rd(rm, 1)
    r = rd(rough, 0); return np.dstack([np.full_like(r, metal), r, np.full_like(r, 255)])
def shine(o):      # leather takes a worn polish; wool and linen, over .8 rough, stay as they are
    r = o[..., 1].astype(np.float32); o = o.copy(); o[..., 1] = (r * (.70 + .30 * np.clip((r / 255 - .74) / .12, 0, 1))).astype(np.uint8); return o
def mat(name, colour, normal=None, mr=None, rough=.5, alpha=None, two=False, nscale=1., q=90):
    m = {"name": name, "pbrMetallicRoughness": {"baseColorTexture": {"index": tex(colour, q)}, "metallicFactor": 1 if mr is not None else 0, "roughnessFactor": 1 if mr is not None else rough}}
    if mr is not None: m["pbrMetallicRoughness"]["metallicRoughnessTexture"] = {"index": tex(mr, 88)}
    if normal is not None: m["normalTexture"] = {"index": tex(normal, 90, True), "scale": nscale}
    if alpha: m["alphaMode"] = alpha; m.update({"alphaCutoff": .35} if alpha == "MASK" else {})
    if two: m["doubleSided"] = True
    mats.append(m); return len(mats) - 1
lin = lambda q: np.where(q <= .04045, q / 12.92, ((q + .055) / 1.055) ** 2.4)
def strands(d, share, rows, widen):
    """Fewer, wider ribbons with fewer steps in each: every ribbon is pairs of points from root to tip."""
    import scipy.sparse as sp; from scipy.sparse.csgraph import connected_components as cc
    f, m = d["f"], len(d["v"]); _, l = cc(sp.coo_matrix((np.ones(len(f) * 2), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), (m, m)), directed=False); st_ = np.flatnonzero(np.r_[True, l[1:] != l[:-1]]); n = np.diff(np.r_[st_, m]) // 2; rng = np.random.default_rng(5); on = np.sort(rng.permutation(len(st_))[: int(len(st_) * share)]); out = {k: [] for k in d if k != "f"}; F = []; b = 0; w = rows
    for q in np.unique(n[on]):
        s = st_[on][n[on] == q]; r = np.unique(np.round(np.linspace(0, q - 1, min(w, q))).astype(int)); i = (s[:, None, None] + r[None, :, None] * 2 + np.arange(2)[None, None]); k = len(r)
        for key in out: out[key].append(d[key][i.reshape(-1)])
        a, e = out["v"][-1].reshape(-1, 2, 3).transpose(1, 0, 2); c = (a + e) / 2; out["v"][-1] = np.stack([c + (a - c) * widen, c + (e - c) * widen], 1).reshape(-1, 3); g = b + (np.arange(len(s)) * 2 * k)[:, None] + np.arange(k - 1)[None] * 2; F.append(np.stack([g, g + 1, g + 3, g, g + 3, g + 2], -1).reshape(-1, 3)); b += len(s) * 2 * k
    o = {k: np.concatenate(a) for k, a in out.items()}; f = np.concatenate(F); v = o["v"]; fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); back = (fn * o["n"][f].sum(1)).sum(1) < 0; f[back] = f[back][:, ::-1]; return {**o, "f": f}
THIN = {"hair": [(.78, 7, 1.1), (.36, 5, 1.6), None], "beard": [(1, 3, 1), (.42, 3, 1.5), None], "brows": [(1, 4, 1), (1, 3, 1), None], "lashes": [(1, 4, 1), (.5, 3, 1.5), None]}
def prim(n, m, tint=False):
    d = dict(np.load(S + "r-" + ("outfit" if n == "cowl" else n) + ".npz"))
    if n == "cowl" or n == "outfit" and LOD < 2: g = (d["part"][d["f"]] == 5).all(1); f = d["f"][g if n == "cowl" else ~g]; u, i = np.unique(f, return_inverse=True); d = {**{k: d[k][u] for k in ("v", "n", "uv", "j", "w")}, "f": i.reshape(-1, 3)}
    if n == "cowl": x0, y0, w0, h0 = np.load(S + "cowl-box.npy"); d["uv"] = np.stack([(d["uv"][:, 0] * 4096 - x0) / w0, 1 - ((1 - d["uv"][:, 1]) * 4096 - y0) / h0], 1)
    d = strands({k: d[k] for k in ("v", "n", "uv", "c", "t", "j", "w", "f") if k in d}, *THIN[n][LOD]) if n in THIN else d; v = (d["v"] / 1000).astype(np.float32); uv = d["uv"].astype(np.float32).copy(); uv[:, 1] = 1 - uv[:, 1]; nn = d["n"] / np.maximum(np.linalg.norm(d["n"], axis=1, keepdims=True), 1e-9); a = {"POSITION": acc(v, "VEC3"), "NORMAL": acc(nn.astype(np.float32), "VEC3"), "TEXCOORD_0": acc(uv, "VEC2"), "JOINTS_0": acc(d["j"], "VEC4"), "WEIGHTS_0": acc(d["w"], "VEC4")}
    if tint and "c" in d: a["COLOR_0"] = acc(np.clip(lin(d["c"] / 255) / lin(np.array(118 / 255)), 0, 1).astype(np.float32), "VEC3")
    if n in ("hair", "beard", "shell") and LOD < 2:      # what the game's own hair light reads: the way each strand runs, the broad form under it, and how deep it lies
        from scipy.spatial import cKDTree
        if n == "shell": r = np.load(S + "r-hair.npz"); i = cKDTree(r["v"]).query(d["v"], k=6)[1]; tg = (r["t"][i] * np.sign((r["t"][i] * r["t"][i[:, :1]]).sum(-1, keepdims=True))).sum(1); cav = np.full(len(v), .35)
        else: tg = d["t"]; l = d["c"] @ np.array([.3, .59, .11]); cav = np.clip(1 - l / np.percentile(l, 70), 0, 1) * .6
        tg = tg / np.maximum(np.linalg.norm(tg, axis=1, keepdims=True), 1e-9); sm = np.load(S + "r-shell.npz"); i = cKDTree(sm["v"]).query(d["v"], k=24)[1]; px = sm["n"][i].mean(1) if n != "beard" else nn; px = px / np.maximum(np.linalg.norm(px, axis=1, keepdims=True), 1e-9); m1 = np.full((len(v), 1), {"hair": .36, "shell": .30, "beard": .30}[n]); a["_HAIR_TANGENT"] = acc(np.c_[tg, m1].astype(np.float32), "VEC4"); a["_HAIR_PROXY"] = acc(np.c_[px, cav].astype(np.float32), "VEC4")
    return {"attributes": a, "indices": acc(d["f"].reshape(-1).astype(np.uint32), "SCALAR", 34963), "material": m}
HA = os.environ.get("HAIR", "BLEND")
parts = [("outfit", mat("outfit", grade(rd("outfit-colour", 1), .66), rd("outfit-normal", 1), shine(orm(rm="outfit-rm")), nscale=1.15), False), ("gear", mat("gear", gearcol(), rd("extras-normal", 1), shine(orm(rm="extras-rm"))), False, "extras"), ("head", mat("skin", rd("head-colour", 1), rd("head-normal", 1), orm("head-rough"), q=94), False), ("hands", mat("hand-card", rd("hands-colour", 1), rd("hands-normal", 1), orm("hands-rough"), q=94), False), ("eyes", mat("eye", rd("eyes-colour", 1), rough=.12, q=95), False), ("scalp", mat("hair-cap", rd("shell-colour", 1), rd("shell-normal", 1), rough=.95), False, "shell")]
for n, src in (("hair", "hair"), ("beard", "beard"), ("brows", "brows")): parts.append((n, mat(n, rd(src + "-colour"), rough=.9 if n != "brows" else .75, alpha=HA, two=True), True))
la = rd("lashes-colour"); parts.append(("lashes", mat("lashes", la, rough=1., two=True), False))
if LOD < 2: parts.insert(1, ("cowl", mat("cowl", grade(cv2.imread(S + "cowl-colour.png"), .66), *[cv2.imread(S + f"cowl-{q}.png") for q in ("normal", "rm")], q=92), False))
parts = [p for p in parts if p[0] not in THIN or THIN[p[0]][LOD]]
kids = {n: [i for i, p in enumerate(par) if p == n] for n in names}; ix = {n: i for i, n in enumerate(names)}
for i, n in enumerate(names): t = pos[i] - (pos[ix[par[i]]] if par[i] else 0); nodes.append({"name": n, "translation": [round(float(q), 6) for q in t], **({"children": kids[n]} if kids[n] else {})})
a_, q_ = np.radians(-30) / 2, np.array([.0, 1.255, -.315]); nodes.append({"name": "BowStow", "translation": (q_ - pos[ix["Spine2"]]).round(5).tolist(), "rotation": [round(float(k), 6) for k in (-np.sin(a_), np.cos(a_), 0, 0)]}); nodes[ix["Spine2"]].setdefault("children", []).append(len(nodes) - 1)      # his longbow rides here, limbs back, until he shoots
ibm = np.tile(np.eye(4, dtype=np.float32), (len(names), 1, 1)); ibm[:, 3, :3] = -pos; skins = [{"joints": list(range(len(names))), "skeleton": 0, "inverseBindMatrices": acc(ibm.reshape(-1, 16), "MAT4", None)}]; mesh_nodes = []
meshes.append({"name": "thalbern", "primitives": [prim(p[3] if len(p) > 3 else p[0], p[1], p[2]) for p in parts]}); nodes.append({"name": "Thalbern", "mesh": 0, "skin": 0}); mesh_nodes.append(len(nodes) - 1)
nodes.append({"name": "Armature", "children": [0]}); root = len(nodes) - 1
g = {"asset": {"version": "2.0", "generator": "thalbern-opus build scripts"}, "scene": 0, "scenes": [{"nodes": [root] + mesh_nodes}], "nodes": nodes, "meshes": meshes, "skins": skins, "materials": mats, "textures": textures, "images": images, "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}], "accessors": accs, "bufferViews": views, "extensionsUsed": ["EXT_texture_webp"], "extensionsRequired": ["EXT_texture_webp"]}
while len(blob) % 4: blob.append(0)
g["buffers"] = [{"byteLength": len(blob)}]; j = json.dumps(g, separators=(",", ":")).encode(); j += b" " * (-len(j) % 4)
with open(OUT, "wb") as f: f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(blob))); f.write(struct.pack("<II", len(j), 0x4E4F534A)); f.write(j); f.write(struct.pack("<II", len(blob), 0x004E4942)); f.write(blob)
print(OUT, "%.1f MB" % (len(blob) / 1e6), sum(accs[q["indices"]]["count"] for m in meshes for q in m["primitives"]) // 3, "triangles")
