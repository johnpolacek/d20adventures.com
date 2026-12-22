# Everything in one space: millimetres, X his left, Y up from the floor, Z ahead.
import os, numpy as np
S = (__import__("os").environ["THALBERN_WORK"] + "/"); HS, HO = 1.03, np.array([3., 1671., -8.])
for n, src in (("head", "head-sunk"), ("eyes", "eyes"), ("shell", "shell"), ("hair", "hair"), ("beard", "beard"), ("brows", "brows"), ("lashes", "lashes")):
    d = dict(np.load(S + src + ".npz")); d["v"] = d["v"] * HS + HO; np.savez(S + "w-" + n + ".npz", **d)
for n in ("outfit", "hands", "extras"):
    if os.path.exists(S + n + ".npz"): np.savez(S + "w-" + n + ".npz", **dict(np.load(S + n + ".npz")))
