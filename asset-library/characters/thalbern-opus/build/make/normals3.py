# Surface normals of each plate: one pass over the whole for the broad form, tiles for the fine form.
import cv2, os, sys, time
import numpy as np, onnxruntime as ort
R = os.path.expanduser("~/Desktop/d20-asset-library/thalbern-opus/refs/")
S = (__import__("os").environ["THALBERN_WORK"] + "/")
o = ort.SessionOptions(); o.intra_op_num_threads = 6; o.enable_cpu_mem_arena = False
s = ort.InferenceSession(os.path.expanduser("~/.cache/david/normal-model-vitl16_384.onnx"), o, providers=["CPUExecutionProvider"])
name = s.get_inputs()[0].name
print([(i.name, i.shape) for i in s.get_inputs()], [(x.name, x.shape) for x in s.get_outputs()])
def run(img):
    n = img.shape[0]
    x = cv2.resize(img, (512, 512), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    y = s.run(None, {name: x.transpose(2, 0, 1)[None]})[0]
    y = np.asarray(y).reshape(-1, *y.shape[-3:])[0].transpose(1, 2, 0)
    y = cv2.resize(y, (n, n), interpolation=cv2.INTER_CUBIC)
    return y / (np.linalg.norm(y, axis=-1, keepdims=True) + 1e-8)
unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-8)
T = int(os.environ.get("TILE", 768))
for n in sys.argv[1:]:
    t0 = time.time()
    im = cv2.imread((S if "warped" in n else R) + n + ".png"); h, w = im.shape[:2]
    m = max(h, w); py, px = (m - h) // 2, (m - w) // 2
    sq = cv2.copyMakeBorder(im, py, m - h - py, px, m - w - px, cv2.BORDER_REPLICATE)
    g = run(sq)[py:py + h, px:px + w]
    acc = np.zeros((h, w, 3), np.float32); wt = np.zeros((h, w, 1), np.float32)
    ys = np.unique(np.linspace(0, h - T, max(2, round((h - T) / (T * .5)) + 1)).astype(int))
    xs = np.unique(np.linspace(0, w - T, max(2, round((w - T) / (T * .5)) + 1)).astype(int))
    r = np.hanning(T + 2)[1:-1]; win = (np.outer(r, r) + 1e-3)[..., None].astype(np.float32)
    for y in ys:
        for x in xs:
            t = run(im[y:y + T, x:x + T])
            # A tile sees no whole head, so its broad form is taken from the pass that does.
            gg = g[y:y + T, x:x + T]
            sig = 28
            t = unit(t + cv2.GaussianBlur(gg, (0, 0), sig) - cv2.GaussianBlur(t, (0, 0), sig))
            acc[y:y + T, x:x + T] += t * win; wt[y:y + T, x:x + T] += win
    f = unit(acc / wt)
    np.save(S + n + "-n.npy", f.astype(np.float16))
    vis = lambda q: ((q * .5 + .5) * 255).clip(0, 255).astype(np.uint8)
    cv2.imwrite(S + n + "-n.jpg", np.hstack([im, vis(g), vis(f)])[..., :])
    print(n, "centre normal", f[h // 2, w // 2], "%.0f s" % (time.time() - t0), flush=True)
