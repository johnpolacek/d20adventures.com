# Lays the matched pictures out with no names, in a new order for every judge and every subject.
import cv2, numpy as np, json, os, random
S = (__import__("os").environ["THALBERN_WORK"] + "/"); IDS = ["thalbern-opus", "thalbern-new", "thalbern-hand-sculpt"]; key = {}; rnd = random.Random(20261221 * 7 + 13)
def get(i, l, n): a = cv2.imread(S + f"cmp/{i}-lod{l}-{n}.png"); assert a is not None, (i, l, n); return a
def tag(a, t): a = a.copy(); cv2.rectangle(a, (0, 0), (90, 90), (235, 235, 235), -1); cv2.putText(a, t, (18, 70), cv2.FONT_HERSHEY_SIMPLEX, 2.2, (20, 20, 20), 5, cv2.LINE_AA); return a
single = {"face": [(0, n) for n in ("face-front", "face-left", "face-right", "face-side", "face-back")], "hands": [(0, n) for n in ("hand-right", "hand-left", "hand-grip")]}
sheet = {"body": [(0, n) for n in ("body-front", "body-q", "body-left", "body-back", "body-right")], "walk": [(0, n) for n in ("walk-a", "walk-b", "walk-c")], "shoot": [(0, n) for n in ("shoot-a", "shoot-b", "shoot-c")], "swing": [(0, n) for n in ("swing-a", "swing-b", "swing-c")], "middle-distance": [(1, n) for n in ("face-front", "body-q", "body-back", "walk-a", "shoot-b", "swing-b")], "far-distance": [(2, n) for n in ("body-q", "body-back", "walk-a", "shoot-b", "swing-b")]}
for j in range(1, 7):
    D = S + f"blind/judge{j}/"; os.makedirs(D, exist_ok=True); key[f"judge{j}"] = {}
    for sub, shots in (single if j <= 3 else sheet).items():
        o = IDS[:]; rnd.shuffle(o); key[f"judge{j}"][sub] = dict(zip("ABC", o)); os.makedirs(D + sub, exist_ok=True)
        for n, (l, shot) in enumerate(shots):
            ims = [tag(get(i, l, shot), "ABC"[k]) for k, i in enumerate(o)]
            if j <= 3: [cv2.imwrite(D + f"{sub}/{n + 1}-{'ABC'[k]}.png", a) for k, a in enumerate(ims)]
            else:
                m = np.concatenate([a[:, 270:-270] if sub == "body" else a for a in ims], 1); m = cv2.resize(m, None, fx=min(1, 2560 / m.shape[1]), fy=min(1, 2560 / m.shape[1]), interpolation=cv2.INTER_AREA); cv2.imwrite(D + f"{sub}/{n + 1}.png", m)
    for c in ("front", "back"): a = cv2.imread((__import__("os").environ["D20_REPO"] + f"/public/stage/fixtures/the-midnight-summons/thalbern-{c}.webp"), -1); al = a[..., 3:] / 255. if a.shape[2] == 4 else 1; cv2.imwrite(D + f"reference-{c}.png", (a[..., :3] * al + 150 * (1 - al)).astype(np.uint8))
json.dump(key, open(S + "blind-key.json", "w"), indent=1)
o = [cv2.resize(np.concatenate([get(i, 0, n)[:1800] for i in IDS], 1), None, fx=.6, fy=.6, interpolation=cv2.INTER_AREA) for n in ("face-front", "body-q")]; cv2.imwrite(S + "own.png", np.concatenate(o, 0))
