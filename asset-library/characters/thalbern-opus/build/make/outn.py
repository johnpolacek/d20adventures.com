# The outfit's fine shape as a tangent map against the thinned loops.
import pickle, cv2, time
from tube import *; from raster import *
T = 4096; parts = pickle.load(open(S + "parts.pkl", "rb")); names = ["torso", "armL", "armR", "legL", "legR", "cowl", "pelvis"]; b = 0; o = {k: [] for k in ("v", "n", "uv", "s", "f", "part")}
for i, n in enumerate(names): p = parts[n]; [o[k].append(p[k]) for k in ("v", "n", "uv", "s")]; o["f"].append(p["f"] + b); o["part"].append(np.full(len(p["v"]), i)); b += len(p["v"])
o = {k: np.concatenate(a) for k, a in o.items()}; np.savez(S + "outfit.npz", **o)
v, f, uv, n = o["v"].astype(np.float32), o["f"], o["uv"][o["f"]].astype(np.float32), o["n"].astype(np.float32); a = np.load(S + "atlas.npz"); world, cover = a["world"], a["cover"]
fid, ba = raster(uv[::-1].astype(np.float64), T); fid = np.where(fid >= 0, len(f) - 1 - fid, -1); m = (fid >= 0) & cover; fr = frame(v, f, uv); out = np.full((T, T, 3), (255, 128, 128), np.uint8)      # outer faces last, so the lining does not paint over them
for y in range(0, T, 256):
    yy, xx = np.nonzero(m[y:y + 256]); yy += y
    if not len(yy): continue
    t = fid[yy, xx]; b1, b2 = ba[yy, xx, 0], ba[yy, xx, 1]; nn = unit(n[f[t, 0]] * (1 - b1 - b2)[:, None] + n[f[t, 1]] * b1[:, None] + n[f[t, 2]] * b2[:, None]).astype(np.float32); x = to_tangent(world[yy, xx].astype(np.float32), nn, fr, t); out[yy, xx] = ((x * .5 + .5) * 255 + .5)[:, ::-1].clip(0, 255)
cv2.imwrite(S + "outfit-normal.png", pad(out, m)); print("outfit", len(f), "triangles; normal map covers %.2f" % m.mean())
# each tube's texture meets itself at the back: the last few columns either side are carried across the join
PLACE = {"legL": (0, 0, 490, 1050), "legR": (490, 0, 490, 1050), "armL": (980, 0, 398, 643), "armR": (1380, 0, 398, 643), "cowl": (980, 645, 798, 270), "torso": (0, 1052, 1130, 726), "pelvis": (1132, 917, 646, 200)}
im = cv2.imread(S + "outfit-normal.png").astype(np.float32)
for x0, y0, wm, hm in PLACE.values():
    X0, Y0, W, H = [int(round(q * 2.3)) for q in (x0, y0, wm, hm)]; W -= 12; H -= 12; X0 += 6; Y0 += 6; m = 12; a, b = im[Y0:Y0 + H, X0 + W - m - 1].copy(), im[Y0:Y0 + H, X0 + m].copy()
    for k in range(2 * m): t = (k + 1) / (2 * m + 1); x = X0 + (W - m + k) % W; im[Y0:Y0 + H, x] = a * (1 - t) + b * t
    im[Y0:Y0 + H, X0 - 6:X0] = im[Y0:Y0 + H, X0 + W - 6:X0 + W]; im[Y0:Y0 + H, X0 + W:X0 + W + 6] = im[Y0:Y0 + H, X0:X0 + 6]
cv2.imwrite(S + "outfit-normal.png", im.clip(0, 255).astype(np.uint8))
