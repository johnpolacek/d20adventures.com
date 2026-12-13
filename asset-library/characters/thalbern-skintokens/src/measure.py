"""Paired local distortion metrics, on evaluated Blender meshes."""

import json
import sys
from pathlib import Path

import numpy as np
from scipy.spatial import ConvexHull

from contacts import patch


def triangles(v, t):
    a, b, c = v[t].transpose(1, 0, 2)
    length = lambda x: np.linalg.norm(x, axis=-1)
    return np.column_stack([length(a - b), length(b - c), length(c - a)]), length(np.cross(a - b, c - b))


def run(kind):
    folder = Path("work") / kind
    m = dict(np.load(folder / "mesh.npz"))
    plan = json.loads((folder / "plan.json").read_text())
    contacts = json.loads((folder / "contacts.json").read_text())
    keys = list(next(iter(contacts.values())).keys())
    metrics = []
    for i, p in enumerate(plan["poses"]):
        region, mask = patch(m, p)
        t = m["tri"][region]
        v = m["rest"].astype(float)
        lengths, area = triangles(v, t)
        volume = ConvexHull(v[mask]).volume
        stats = {}
        for tag in keys:
            xyz = np.load(folder / (tag + ".npy"), mmap_mode="r")[i].astype(float)
            edges, areas = triangles(xyz, t)
            stretch = (edges / lengths).max(1)
            hull = ConvexHull(xyz[mask]).volume / volume
            # Geometric area retention weighted by the rest triangle area.
            loss = np.maximum(area - areas, 0).sum() / area.sum()
            stats[tag] = dict(
                p99=float(np.quantile(stretch, 0.99)),
                over150=int((stretch > 1.5).sum()),
                shrink=100 * float(loss),
                hull=100 * hull,
                **contacts[p["bone"]][tag],
            )
        metrics.append(dict(**p, triangles=len(t), stats=stats))
    sites = ["shoulder", "elbow", "hip", "knee"]
    summary = {}
    for key in keys:
        summary[key] = {}
        for site in sites:
            pair = [m["stats"][key] for m in metrics if m["site"] == site]
            summary[key][site] = {
                k: (
                    int(sum(v[k] for v in pair))
                    if k in ["newPairs", "over150", "touched"]
                    else round(float(np.mean([v[k] for v in pair])), 4)
                )
                for k in pair[0]
            }
        print(key, "  p99, shrink%, volume%, >1.5x, contacts  (shoulder elbow hip knee)")
        print(
            "   "
            + "    ".join(
                "{p99:.2f} {shrink:.1f} {hull:.1f} {over150:d} {newPairs:d}".format(**v)
                for v in summary[key].values()
            )
        )

    # Select from actual model samples, never the control. Use mean
    # ranks to avoid mixing units. Shoulders and knees count double.
    def comparison(tag, site):
        r = summary[tag][site]
        return [r["p99"], r["shrink"], r["touched"], abs(np.log(r["hull"] / 100))]

    candidates = keys[1:]
    rank = {tag: 0.0 for tag in candidates}
    for site in sites:
        factor = 2 if site in ["shoulder", "knee"] else 1
        matrix = np.array([comparison(k, site) for k in candidates])
        for k, row in zip(candidates, matrix):
            rank[k] += factor * float(np.sum((matrix < row) + 0.5 * (matrix == row))) / 24
    best = min(rank, key=rank.get)
    result = {
        "frames": plan["frames"],
        "measurements": metrics,
        "means": summary,
        "rank": rank,
        "selected": best,
    }
    Path("work", kind + "-results.json").write_text(json.dumps(result, indent=2) + "\n")
    print("Ranks", rank, "selected", best)


if __name__ == "__main__":
    run(sys.argv[1])
