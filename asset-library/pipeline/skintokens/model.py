"""Local MLX SkinTokens, adapted from the frozen Thalbern trial.
Decode only the required joints. The source rig and hierarchy stay fixed.
See NOTICE for the upstream MIT license.
"""

import collections
import hashlib
import os
import pickle
import subprocess
import tempfile
import time
import zipfile
from pathlib import Path

import mlx.core as mx
import numpy as np
from mlx import nn
from scipy.spatial import cKDTree

CHECKPOINT = "https://huggingface.co/VAST-AI/SkinTokens/resolve/79736cad0fd84de384d5eede659b4ebd24effe33/experiments/articulation_xl_quantization_256_token_4/grpo_1400.ckpt"
MODEL = Path(os.environ.get("D20_SKINTOKENS_MODEL", Path.home() / ".cache/d20-skintokens/grpo_1400.ckpt"))
SHA = "f4e4706a11cfb520cdde65156a0358545e4fbf8f36237aca01ea5e79d5cb5692"
W = {}
DT = mx.bfloat16
mx.set_cache_limit(100 * 1024**2)
start = time.monotonic()


def status(*args):
    print(
        round(time.monotonic() - start, 1),
        *args,
        "peak",
        int(mx.get_peak_memory() / 2**20),
        "MiB",
        flush=True,
    )


class Descriptor(pickle.Unpickler):
    # A restricted reader for the known Torch ZIP layout. Never instantiate
    # objects from the archive. Require the pinned digest before opening.
    def persistent_load(self, pid):
        kind, dtype, key, _, count = pid
        assert kind == "storage" and dtype == "BFloat16Storage" and str(key).isdigit()
        return key, count

    def find_class(self, module, name):
        if (module, name) == ("collections", "OrderedDict"):
            return collections.OrderedDict
        if (module, name) == ("torch", "BFloat16Storage"):
            return name
        if (module, name) == ("torch._utils", "_rebuild_tensor_v2"):
            return self.tensor
        raise ValueError((module, name))

    @staticmethod
    def tensor(storage, offset, shape, stride, *args):
        assert offset == 0 and stride[-1] == 1 and np.prod(shape) == storage[1]
        return storage[0], shape


def load(prefix):
    W.clear()
    mx.clear_cache()
    with zipfile.ZipFile(MODEL) as zipf:
        with zipf.open("grop_1400/data.pkl") as stream:
            info = Descriptor(stream).load()
        assert info["hyper_parameters"]["model_config"]["tokens_per_skin"] == 4
        for name, (key, shape) in info["state_dict"].items():
            if name.startswith(prefix):
                b = zipf.read("grop_1400/data/" + str(key))
                t = mx.array(np.frombuffer(b, "<u2").reshape(shape)).view(mx.bfloat16)
                W[name] = t
                mx.eval(t)
    status("loaded", prefix, len(W))


def linear(x, k):
    y = x @ W[k + ".weight"].T
    return y + W[k + ".bias"] if k + ".bias" in W else y


def norm(x, k):
    return mx.fast.layer_norm(x, W[k + ".weight"], W[k + ".bias"], 1e-5)


def rms(x, k, eps=1e-6):
    return mx.fast.rms_norm(x, W[k + ".weight"], eps)


def attend(q, k, v):
    # Use fused attention and cap temporary score matrix sizes on older Macs.
    q, k, v = (z.transpose(0, 2, 1, 3) for z in (q, k, v))
    parts = []
    cap = 48 if k.shape[2] > 10000 else 4096
    for i in range(0, q.shape[2], cap):
        a = mx.fast.scaled_dot_product_attention(q[:, :, i : i + cap], k, v, scale=q.shape[-1] ** -0.5)
        if cap == 48:
            mx.eval(a)
        parts.append(a.transpose(0, 2, 1, 3))
    return mx.concatenate(parts, 1).reshape(q.shape[0], q.shape[2], -1)


def fourier(cloud, pmpe):
    xyz = cloud[:, :3]
    bands = np.arange(8, dtype="f")
    freq = 2**bands
    u = xyz[..., None] * freq
    if pmpe:
        u *= np.float32(np.pi)
        f = (bands + 1) / 8
        phase = (8 ** (1 - f) + f) * np.float32(2 * np.pi)
        p = xyz[..., None] * np.float32(np.pi / 2) + phase
        sn, cs = np.sin(u) + np.sin(p), np.cos(u) + np.cos(p)
    else:
        sn, cs = np.sin(u), np.cos(u)
    return mx.array(
        np.column_stack([xyz, sn.reshape(len(xyz), -1), cs.reshape(len(xyz), -1), cloud[:, 3:]]), DT
    )[None]


def fps(cloud, count, seed):
    subset = np.random.default_rng(seed).choice(len(cloud), 4 * count, replace=False)
    points = cloud[subset, :3]
    ids = []
    d = np.full(len(points), np.inf, "f")
    pick = 0
    for _ in range(count):
        ids.append(subset[pick])
        d = np.minimum(d, np.sum((points - points[pick]) ** 2, axis=1))
        pick = d.argmax()
    return mx.array(np.asarray(ids, np.int32))


def encode_mesh(cloud):
    root = "mesh_encoder.encoder."
    key = root + "cross_attn."
    data = linear(fourier(cloud, False), root + "input_proj")
    x = data[:, fps(cloud, 512, 0)]
    q = linear(norm(x, key + "ln_1"), key + "attn.c_q").reshape(1, -1, 8, 64)
    k, v = mx.split(linear(norm(data, key + "ln_2"), key + "attn.c_kv").reshape(1, -1, 8, 128), 2, axis=-1)
    for i in range(-1, 8):
        if i >= 0:
            key = root + f"self_attn.resblocks.{i}."
            combined = linear(norm(x, key + "ln_1"), key + "attn.c_qkv")
            q, k, v = mx.split(combined.reshape(1, -1, 8, 192), 3, -1)
        x = x + linear(attend(q, k, v), key + "attn.c_proj")
        y = norm(x, key + ("ln_3" if i < 0 else "ln_2"))
        x = x + linear(nn.gelu(linear(y, key + "mlp.c_fc")), key + "mlp.c_proj")
        mx.eval(x)
    x = linear(norm(x, root + "ln_post"), "output_proj.0")
    return rms(x, "output_proj.1", 2**-7)


def transformer(x, cache, parents=None):
    # Qwen3-0.6B architecture with the checkpoint's 896-wide residual stream.
    batch, n, _ = x.shape
    output = []
    for i in range(28):
        key = f"transformer.model.layers.{i}."
        att = key + "self_attn."
        y = rms(x, key + "input_layernorm")

        def project(letter, h, y=y, att=att):
            return linear(y, att + letter + "_proj").reshape(batch, n, h, 128)

        offset = cache[i][0].shape[2] + cache[i][2].shape[2] if cache else 0

        def rope(t, offset=offset):
            return mx.fast.rope(
                t.transpose(0, 2, 1, 3), 128, traditional=False, base=1000000.0, scale=1.0, offset=offset
            )

        q = rope(rms(project("q", 16), att + "q_norm"))
        k = rope(rms(project("k", 8), att + "k_norm"))
        v = project("v", 8).transpose(0, 2, 1, 3)
        if cache:
            pk, pv, oldk, oldv = cache[i]
            k = mx.concatenate([oldk[parents], k], 2)
            v = mx.concatenate([oldv[parents], v], 2)
            output.append((pk, pv, k, v))
            k = mx.concatenate([mx.broadcast_to(pk, (batch, *pk.shape[1:])), k], 2)
            v = mx.concatenate([mx.broadcast_to(pv, (batch, *pv.shape[1:])), v], 2)
        else:
            output.append((k, v, k[:, :, :0], v[:, :, :0]))
        h = mx.fast.scaled_dot_product_attention(q, k, v, scale=128**-0.5, mask="causal" if n > 1 else None)
        x = x + linear(h.transpose(0, 2, 1, 3).reshape(batch, n, -1), att + "o_proj")
        y = rms(x, key + "post_attention_layernorm")
        mlp = key + "mlp."
        x = x + linear(nn.silu(linear(y, mlp + "gate_proj")) * linear(y, mlp + "up_proj"), mlp + "down_proj")
    logits = linear(rms(x[:, -1], "transformer.model.norm"), "transformer.lm_head")
    mx.eval(logits, output)
    return logits.astype(mx.float32), output


def generate(prefix, seq, seed, count, num_beams=3):
    rng = np.random.default_rng(seed)
    embed = W["transformer.model.embed_tokens.weight"]
    x = mx.concatenate([prefix, embed[mx.array(np.asarray(seq, np.int32))][None]], 1)
    cache = []
    parent = None
    paths = np.zeros((1, 0), dtype=np.int32)
    scores = np.zeros(1)
    # Skeleton EOS is already in the prompt. Constrain generation to
    # 4 FSQ codes per input joint. Never sample a replacement skeleton.
    for step in range(count * 4):
        logits, cache = transformer(x, cache, parent)
        logp = np.array(logits - mx.logsumexp(logits, axis=-1, keepdims=True))
        for i, path in enumerate(paths):
            logp[i, np.unique(path)] *= 2
        skin = logp[:, 267:-1]
        choices = np.argpartition(-skin, 4, axis=-1)[:, :5]
        vals = np.take_along_axis(skin, choices, axis=1)
        accept = np.exp(vals - vals.max(1, keepdims=True))
        ordered = np.argsort(-accept, axis=1)
        passed = np.take_along_axis(accept, ordered, 1).cumsum(1) > 0.95 * accept.sum(1, keepdims=True)
        passed[:, 0] = False
        for i, row in enumerate(passed):
            vals[i, ordered[i, 2:][row[1:-1]]] = -np.inf
        totals = (vals + scores[:, None]).ravel()
        # Beam sampling without replacement, followed by score sorting.
        m = min(np.isfinite(totals).sum(), num_beams * 2)
        ix = np.argsort(-(totals + rng.gumbel(size=totals.size)))[:m]
        ix = ix[np.argsort(-totals[ix])[:num_beams]]
        scores = totals[ix]
        parent = mx.array((ix // 5).astype(np.int32))
        next_id = choices.ravel()[ix] + 267
        paths = np.column_stack([paths[ix // 5], next_id])
        x = embed[mx.array(next_id.astype(np.int32))][:, None]
        if step % 32 == 0:
            status("token", step, "beams", len(scores), "mean logp", round(scores[0] / (step + 1), 3))
    return paths[0].reshape(count, 4) - 267


def check_model():
    # Only public weights are downloaded. Never send geometry or use a hosted GPU.
    def verify(path):
        with open(path, "rb") as f:
            if hashlib.file_digest(f, "sha256").hexdigest() != SHA:
                raise ValueError("Unexpected SkinTokens checkpoint hash")

    if not MODEL.exists() and not os.environ.get("D20_SKINTOKENS_MODEL"):
        MODEL.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=MODEL.parent) as scratch:
            download = Path(scratch) / "model"
            subprocess.run(
                ["curl", "-fsSL", "--max-time", "600", "--retry", "1", CHECKPOINT, "-o", download], check=True
            )
            verify(download)
            os.replace(download, MODEL)
    verify(MODEL)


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


def decode(cloud, seed, code):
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
    assert len(code) % 2 == 0
    # Last layer cross-attends from the surface to the 388 latent tokens.
    # Each point is independent given those tokens.
    for i in range(0, len(code), 2):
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
    return prediction


def transfer(points, source, weights):
    tree = cKDTree(source)
    out = np.empty((len(points), weights.shape[1]), "f")
    for i in range(0, len(points), 4096):
        d, idx = tree.query(points[i : i + 4096], k=8)
        a = 1 / (d + 1e-8)
        a /= a.sum(1, keepdims=True)
        out[i : i + len(d)] = np.einsum("ij,ijk->ik", a, weights[idx])
    return out


def predict(vertices, triangles, joints, parents, columns, query, seed):
    centre = (vertices.min(0) + vertices.max(0)) / 2
    mul = 2 / np.ptp(vertices, axis=0).max()

    def normalize(v):
        return ((v - centre) * mul)[:, [0, 2, 1]] * np.array([1, -1, 1], "f")

    j = normalize(joints)
    q = np.rint((j + 1) * 128).clip(0, 255).astype(int)
    # TokenizerPart, articulation, unconstrained names. Use the known joint
    # array in topological order, including the branch parent each time.
    seq = [257, 266, 260]
    previous = -1
    for i in range(len(joints)):
        parent = parents[i]
        if parent != previous:
            seq.extend([256, *q[parent]])
        seq.extend(q[i])
        previous = i
    seq.append(258)
    rng = np.random.default_rng(seed)
    p = normalize(vertices)
    a, b, c = p[triangles].transpose(1, 0, 2)
    normals = np.cross(b - a, c - a)
    area = np.linalg.norm(normals, axis=-1)
    cum = area.astype(float).cumsum()
    take = cum.searchsorted(rng.random(54000) * cum[-1])
    uv = rng.random((len(take), 2))
    uv = np.where(uv.sum(1)[:, None] > 1, 1 - uv, uv)
    xyz = a[take] + (b - a)[take] * uv[:, :1] + (c - a)[take] * uv[:, 1:]
    unit = normals[take] / area[take, None]
    cloud = np.column_stack((xyz, unit)).astype("f")

    load(("mesh_encoder.", "output_proj."))
    prompt = encode_mesh(cloud)
    mx.eval(prompt)
    load("transformer.")
    codes = generate(prompt, seq, seed, len(joints))
    del prompt
    load(root)
    values = decode(cloud, seed, codes[columns])
    W.clear()
    mx.clear_cache()
    return transfer(normalize(query), cloud[:, :3], values)
