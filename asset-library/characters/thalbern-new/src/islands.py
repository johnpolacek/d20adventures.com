# Run on the editable bind mesh. Distinguish a fold within a surface
# from overlapping layers of the costume, before material batching.
import bpy
from mathutils.bvhtree import BVHTree
import json
from pathlib import Path

records = []
for obj in bpy.context.scene.objects:
    if obj.type != "MESH":
        continue
    mesh = obj.data
    mesh.calc_loop_triangles()
    points = [p.co.copy() for p in mesh.vertices]
    tri = [tuple(t.vertices) for t in mesh.loop_triangles]
    # Rows at a wrap seam may have separate UVs and matching positions.
    # Use rounded position only to ignore neighbours at the seam.
    coords = [tuple(round(v, 6) for v in p) for p in points]
    roots = list(range(len(points)))

    def find(k):
        while roots[k] != k:
            roots[k] = roots[roots[k]]
            k = roots[k]
        return k

    for a, b, c in tri:
        r = find(a)
        roots[find(b)] = r
        roots[find(c)] = r
    tree = BVHTree.FromPolygons(points, tri, all_triangles=True)
    same = separate = 0
    for i, j in tree.overlap(tree):
        if i >= j:
            continue
        a, b = tri[i], tri[j]
        if find(a[0]) != find(b[0]):
            separate += 1
        elif not {coords[k] for k in a}.intersection(coords[k] for k in b):
            same += 1
    records.append(dict(part=obj.name, triangles=len(tri), within=same, between=separate))
print("Crossing triangle pairs inside each unmerged part")
for r in records:
    if r["within"]:
        print(r)
Path("proof/islands.json").write_text(json.dumps(records, indent=2) + "\n")
