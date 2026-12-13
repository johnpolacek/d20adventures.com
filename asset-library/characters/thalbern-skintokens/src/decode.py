"""Decode predicted SkinTokens in groups to limit working memory."""

import sys
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from infer import attend, fourier, fps, linear, load, mx, nn, norm, status
from raw import Source, samples

root = "vae.model."


def block(x, key, context=None):
    cross = context is not None
    kind = "2" if cross else "1"
    att = key + "attn" + kind + "."
    y = norm(x, key + "norm" + kind)
    h = norm(context, att + "norm_cross") if cross else y

    def proj(t, n):
        return linear(t, att + "to_" + n).reshape(t.shape[0], -1, 12, 64)

    # Tripo2 stores head-major QKV across separate projection matrices.
    q, k, v = proj(y, "q"), proj(h, "k"), proj(h, "v")

    def split(*t):
        combined = mx.concatenate(t, axis=2).reshape(x.shape[0], -1, 12, len(t) * 64)
        return mx.split(combined, len(t), axis=-1)

    if cross:
        k, v = split(k, v)
    else:
        q, k, v = split(q, k, v)
    x = x + linear(attend(q, k, v), att + "to_out.0")
    z = linear(norm(x, key + "norm3"), key + "ff.net.0.proj")
    return x + linear(nn.gelu(z), key + "ff.net.2")


def run(seed):
    cloud, _, centre, mul = samples(seed)
    code = np.load(f"work/runs/tokens{seed}.npy")
    assert code.shape == (52, 4) and code.min() >= 0 and code.max() < 32768
    bands = (code[:, :, None] // (8 ** np.arange(5))) % 8
    latents = linear(mx.array((bands - 4) / 4, mx.bfloat16), root + "FSQ.project_out")
    emb = fourier(cloud, True)
    enc = root + "cond_encoder."
    pts = linear(emb, enc + "proj_in")
    h = block(pts[:, fps(cloud, 384, seed + 1)], enc + "blocks.0.", pts)
    for i in (1, 2):
        h = block(h, enc + f"blocks.{i}.")
    cond = linear(norm(h, enc + "norm_out"), root + "cond_quant")
    mx.eval(cond, latents)
    del pts
    dec = root + "decoder."
    query = linear(emb, dec + "proj_query")
    mx.eval(query)
    status("condition", seed, cond.shape)
    chunks = []
    # Last layer cross-attends from the surface to the 388 latent tokens.
    # Each point is independent given those tokens.
    for i in range(0, 52, 2):
        z = mx.concatenate([latents[i : i + 2], mx.repeat(cond, 2, axis=0)], axis=1)
        z = linear(z, root + "post_quant")
        for layer in range(10):
            z = block(z, dec + f"blocks.{layer}.")
        mx.eval(z)
        pair = []
        for j in range(0, len(cloud), 6144):
            x = block(mx.repeat(query[:, j : j + 6144], 2, axis=0), dec + "blocks.10.", z)
            p = linear(norm(x, dec + "norm_out"), dec + "proj_out")
            p = mx.sigmoid(p.astype(mx.float32))
            pair.append(np.asarray(p[:, :, 0]).T)
        pair = np.vstack(pair)
        if i % 8 == 0:
            status("pair", i, pair.max(0), np.round(pair.sum(0)))
        chunks.append(pair)
    prediction = np.column_stack(chunks)
    assert np.isfinite(prediction).all()
    src = Source()
    coords = cloud[:, [0, 2, 1]] * np.array([1, 1, -1], "f") / mul + centre
    np.savez(f"work/runs/surface{seed}.npz", coords=coords, weights=prediction)
    # VAST's eight-neighbour inverse-distance transfer, applied once per
    # unique source position so the split UV edges follow one another.
    target = np.unique(src.v, axis=0)
    dense = transfer(target, coords, prediction)
    np.savez(f"work/runs/skin{seed}.npz", verts=target, weights=dense)
    status("total", seed, np.percentile(prediction.sum(1), [0, 1, 10, 50, 90, 99, 100]))
    for i in [0, 5, 6, 7, 8, 9, 26, 27, 44, 45, 46, 48, 49, 50]:
        w = dense[:, i]
        avg = np.average(target, 0, weights=w)
        print(src.names[i], round(w.max(), 2), np.round(avg, 3), np.round(src.joint[i], 3), flush=True)


def transfer(points, source, weights):
    tree = cKDTree(source)
    out = np.empty((len(points), weights.shape[1]), "f")
    for i in range(0, len(points), 4096):
        d, idx = tree.query(points[i : i + 4096], k=8)
        a = 1 / (d + 1e-8)
        a /= a.sum(1, keepdims=True)
        out[i : i + len(d)] = np.einsum("ij,ijk->ik", a, weights[idx])
    return out


if __name__ == "__main__":
    load(root)
    if "--saved" in sys.argv:
        import json

        saved = json.loads(Path("samples.json").read_text())["runs"]
        for seed, record in saved.items():
            np.save(f"work/runs/tokens{seed}.npy", np.array(record["tokens"]).reshape(52, 4))
    for seed in sys.argv[1:]:
        if seed.isdigit():
            run(int(seed))
