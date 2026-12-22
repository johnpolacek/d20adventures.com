# The slope of the surface at every pixel of a picture: one pass over the whole, tiles for the fine form.
# py normals.py <picture.png> ...   writes <work>/<name>-n.npy
import cv2, os, sys, time, numpy as np, onnxruntime as ort

W = os.environ["PERSON_WORK"] + "/"
o = ort.SessionOptions()
o.intra_op_num_threads = 6
o.enable_cpu_mem_arena = False
s = ort.InferenceSession(os.path.expanduser("~/.cache/david/normal-model-vitl16_384.onnx"), o, providers=["CPUExecutionProvider"])
name = s.get_inputs()[0].name
unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-8)


def run(img):
    h, w = img.shape[:2]
    x = cv2.resize(img, (512, 512), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    y = np.asarray(s.run(None, {name: x.transpose(2, 0, 1)[None]})[0])
    return unit(cv2.resize(y.reshape(-1, *y.shape[-3:])[0].transpose(1, 2, 0), (w, h), interpolation=cv2.INTER_CUBIC))


for p in sys.argv[1:]:
    t0 = time.time()
    im = cv2.imread(p)
    h, w = im.shape[:2]
    m = max(h, w)
    py, px = (m - h) // 2, (m - w) // 2
    g = run(cv2.copyMakeBorder(im, py, m - h - py, px, m - w - px, cv2.BORDER_REPLICATE))[py : py + h, px : px + w]
    T = int(os.environ.get("TILE", 640))
    acc, wt = np.zeros((h, w, 3), np.float32), np.zeros((h, w, 1), np.float32)
    st = lambda n: np.unique(np.linspace(0, n - T, max(1, int(np.ceil((n - T) / (T * 0.7))) + 1)).astype(int))
    r = np.hanning(T + 2)[1:-1]
    win = (np.outer(r, r) + 1e-3)[..., None].astype(np.float32)
    for y in st(h):
        for x in st(w):
            t = run(im[y : y + T, x : x + T])
            q = g[y : y + T, x : x + T]
            t = unit(t + cv2.GaussianBlur(q, (0, 0), 28) - cv2.GaussianBlur(t, (0, 0), 28))
            acc[y : y + T, x : x + T] += t * win
            wt[y : y + T, x : x + T] += win
    np.save(W + os.path.basename(p)[:-4] + "-n.npy", unit(acc / wt).astype(np.float16))
    print(p, "%.0f s" % (time.time() - t0), flush=True)
