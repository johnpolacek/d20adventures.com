# The hand's skin: one closed surface from the measured points.
from tube import S; import numpy as np, trimesh; from surf import poisson
d = np.load(S + "hand-pts.npz"); n = len([k for k in d if k[0] == "P"]); K_ = 195. / 685; px = K_ * 2
cl = [(d[f"P{i}"], d[f"N{i}"], (px * px / np.maximum(np.abs(d[f"N{i}"][:, 2]), .15) if i < 2 else np.full(len(d[f"P{i}"]), K_ * 1.2)), d[f"W{i}"]) for i in range(n)]
m = poisson(cl, H=.6, lo=(-100., -110., -45.), size=(220, 320, 90), blur=.6); m.update_faces((np.array(m.vertices)[m.faces][..., 1] > -62).all(1)); m.remove_unreferenced_vertices(); m.export(S + "hand.ply"); print(len(m.faces), m.bounds.round())
