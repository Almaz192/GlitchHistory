"""Temporal flicker / shimmer check for rendered frames (Glitch History, 2026-12-07).

Metric ("zigzag"): for each pixel, luma a = I[t]-I[t-1], b = I[t+1]-I[t]; z = min(|a|, |b|) when a and b have OPPOSITE
signs, else 0 (luma 0..255). Smooth change (a slow fade, an edge sliding across) is monotonic and scores ~0; shimmer,
z-fighting, crawling outlines, alpha-test sparkle and shadow acne flip back and forth and score high.
A FAST camera move over fine detail also scores (texture passing through a pixel), so for moving shots compare against
a supersampled reference of the same frames (--ref): only the EXCESS over the reference is aliasing.

1) render a run of consecutive frames (PNG), and optionally the same frames supersampled (--scale=2) as a reference:
   cd <ROOT>/GlitchHistory/app && source ../tools/env.sh
   npx remotion bundle src/index.ts --out-dir $STUDIO_TMP/<tag>-bundle --log=error
   npx remotion render $STUDIO_TMP/<tag>-bundle <CompId> $STUDIO_TMP/<tag>-run --sequence --image-format=png \
       --frames=400-419 --concurrency=1 --log=error
   (reference: same command + --scale=2 into $STUDIO_TMP/<tag>-ref; it is box-downsampled here)
2) python scripts/flicker_check.py $STUDIO_TMP/<tag>-run [--ref $STUDIO_TMP/<tag>-ref] [--out heat.png]
   python scripts/flicker_check.py video.mp4 --from 400 --to 419 [--out heat.png]        (frames of a finished video)
   python scripts/flicker_check.py --scan video.mp4 [--win 30]       (whole video: score per window, finds hot spans)
   python scripts/flicker_check.py --compare dirA dirB [--ref refdir] --out sheet.png --labels before after
   add --mc to any of these for moving cameras: each pixel is compared with motion-compensated neighbours (block
   phase correlation), so a pan over fine detail no longer counts; still unreliable for whip pans (> ~40 px/frame)
   and strong parallax. Typical: calm shot mc hot% < ~0.5; outline pass on: +10..50 %.

Numbers (analysed at 540x960 by default, --size to change):
  hot%   % of pixel-frames with z >= 6 (a visible flicker step) -- the main number; a calm shot is < ~0.3 %
  zmean  mean zigzag per pixel per frame                         -- overall shimmer energy
  p99.9  99.9th percentile of z                                  -- how strong the worst sparkles are
  with --ref: the same numbers for (z - z_ref) clipped at 0, i.e. flicker the ideal (supersampled) picture does not have
Heat map: per-pixel fraction of frames with z >= 6 (black 0 -> red -> yellow -> white at >= 50 %) over the mean frame.
Things that legitimately flicker (fire, rain, dust, a flash) also score: judge hot spots by WHERE they are.
"""
import argparse, glob, os, shutil, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw

THR = 6.0


def _ffmpeg():
    shared = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "Generations", "tools", "bin", "ffmpeg.exe")
    for c in [shutil.which("ffmpeg"), shared]:  # shared = <ROOT>/Generations/tools/bin/ffmpeg.exe
        if c and os.path.exists(c):
            return c
    sys.exit("ffmpeg not found")


def read_video(path, f0=None, f1=None, size=(540, 960), gray=False):
    W, H = size
    vf = f"scale={W}:{H}:flags=area"
    if f0 is not None:
        vf = f"select='between(n\\,{f0}\\,{f1})'," + vf
    ch = 1 if gray else 3
    cmd = [_ffmpeg(), "-v", "error", "-i", path, "-vf", vf, "-vsync", "0", "-f", "rawvideo", "-pix_fmt", "gray" if gray else "rgb24", "-"]
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE)
    n = W * H * ch
    while True:
        buf = p.stdout.read(n)
        if len(buf) < n:
            break
        a = np.frombuffer(buf, np.uint8)
        yield a.reshape(H, W) if gray else a.reshape(H, W, 3)


def read_dir(d, size=(540, 960)):
    files = sorted(glob.glob(os.path.join(d, "*.png")) + glob.glob(os.path.join(d, "*.jpg")))
    if not files:
        sys.exit(f"no frames in {d}")
    for f in files:
        im = Image.open(f).convert("RGB")
        if im.size != tuple(size):
            im = im.resize(size, Image.BOX)   # box = exact area average for integer factors (the supersampled reference)
        yield np.asarray(im)


def luma(rgb):
    rgb = rgb.astype(np.float32)
    return 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]


def zigzag(prev, cur, nxt):
    a = cur - prev
    b = nxt - cur
    z = np.minimum(np.abs(a), np.abs(b))
    z[(a * b) >= 0] = 0
    return z


# ---------------------------------------------------------------- motion compensation (--mc)
BLK = 48


def _phase_shift(a, b):
    """(dx, dy) such that b(x) ~ a(x - d): sub-pixel phase correlation of two equal blocks; None if unreliable"""
    a = a - a.mean(); b = b - b.mean()
    if a.std() < 1.0 or b.std() < 1.0:
        return None
    w = np.outer(np.hanning(a.shape[0]), np.hanning(a.shape[1]))
    R = np.fft.fft2(b * w) * np.conj(np.fft.fft2(a * w))
    R /= np.abs(R) + 1e-6
    r = np.fft.ifft2(R).real
    y, x = np.unravel_index(np.argmax(r), r.shape)
    if r[y, x] < 0.15:
        return None
    def sub(c, i):
        n = len(c); m, p = c[(i - 1) % n], c[(i + 1) % n]
        return (m - p) / (2 * (m - 2 * c[i] + p) + 1e-9)
    fy, fx = y + sub(r[:, x], y), x + sub(r[y, :], x)
    if fy > r.shape[0] / 2: fy -= r.shape[0]
    if fx > r.shape[1] / 2: fx -= r.shape[1]
    return fx, fy


def _block_motion(cur, other):
    """motion field (per BLK block) that maps `other` onto `cur`: cur(x) ~ other(x - v)"""
    H, W = cur.shape
    ny, nx = H // BLK, W // BLK
    V = np.zeros((ny, nx, 2), np.float32)
    ok = np.zeros((ny, nx), bool)
    S = BLK // 2
    for j in range(ny):
        for i in range(nx):
            y0, x0 = max(0, j * BLK - S), max(0, i * BLK - S)
            y1, x1 = min(H, y0 + 2 * BLK), min(W, x0 + 2 * BLK)
            d = _phase_shift(other[y0:y1, x0:x1], cur[y0:y1, x0:x1])
            if d is not None:
                V[j, i] = d; ok[j, i] = True
    return V, ok


def _warp(img, dx, dy):
    """img sampled at (x - dx, y - dy), bilinear; dx/dy per pixel"""
    H, W = img.shape
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    sx = np.clip(xx - dx, 0, W - 1.001); sy = np.clip(yy - dy, 0, H - 1.001)
    x0 = sx.astype(np.int32); y0 = sy.astype(np.int32); fx = sx - x0; fy = sy - y0
    return (img[y0, x0] * (1 - fx) * (1 - fy) + img[y0, x0 + 1] * fx * (1 - fy)
            + img[y0 + 1, x0] * (1 - fx) * fy + img[y0 + 1, x0 + 1] * fx * fy)


def _candidates(V, ok, shape):
    """per-pixel candidate motions: the pixel's block, its 8 neighbours, and zero (static overlays)"""
    H, W = shape
    ny, nx = ok.shape
    yy, xx = np.mgrid[0:H, 0:W]
    bj = np.clip(yy // BLK, 0, ny - 1); bi = np.clip(xx // BLK, 0, nx - 1)
    out = [(np.zeros(shape, np.float32), np.zeros(shape, np.float32))]
    for oj in (-1, 0, 1):
        for oi in (-1, 0, 1):
            j = np.clip(bj + oj, 0, ny - 1); i = np.clip(bi + oi, 0, nx - 1)
            out.append((V[j, i, 0], V[j, i, 1]))
    return out


def _best_residual(cur, other):
    from scipy.ndimage import uniform_filter
    V, ok = _block_motion(cur, other)
    best_e = None; best_d = None
    for dx, dy in _candidates(V, ok, cur.shape):
        d = cur - _warp(other, dx, dy)
        e = uniform_filter(np.abs(d), 5)
        if best_e is None:
            best_e, best_d = e, d
        else:
            m = e < best_e
            best_e = np.where(m, e, best_e); best_d = np.where(m, d, best_d)
    return best_d


def zigzag_mc(prev, cur, nxt):
    """motion-compensated: the pixel differs from BOTH motion-compensated neighbours in the same direction"""
    a = _best_residual(cur, prev)
    b = _best_residual(cur, nxt)
    z = np.minimum(np.abs(a), np.abs(b))
    z[(a * b) <= 0] = 0
    return z


MC = False


def zstack(frames):
    L = [luma(f) for f in frames]
    if len(L) < 3:
        sys.exit("need >= 3 frames")
    zz = zigzag_mc if MC else zigzag
    return np.stack([zz(L[t - 1], L[t], L[t + 1]) for t in range(1, len(L) - 1)])


def analyse(frames, ref=None):
    """frames: list of HxWx3 uint8 (ref: the same frames supersampled, same size). stats + heat map"""
    Z = zstack(frames)
    if ref is not None:
        if len(ref) != len(frames):
            sys.exit(f"ref has {len(ref)} frames, run has {len(frames)}")
        Z = np.maximum(Z - zstack(ref), 0)
    hot = (Z >= THR)
    return {
        "zmean": float(Z.mean()),
        "hot": float(hot.mean() * 100),
        "p999": float(np.percentile(Z[:, ::3, ::3], 99.9)),
        "heat": hot.mean(0),
        "mean": np.mean(np.stack([f.astype(np.float32) for f in frames]), 0),
        "per": hot.reshape(len(Z), -1).mean(1) * 100,
    }


def heat_image(res, dim=0.4):
    h = np.clip(res["heat"] / 0.5, 0, 1)
    col = np.stack([np.clip(h * 3, 0, 1), np.clip(h * 3 - 1, 0, 1), np.clip(h * 3 - 2, 0, 1)], -1) * 255
    a = np.clip(h * 4, 0, 1)[..., None]
    out = res["mean"] * dim * (1 - a) + col * a
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


def caption(im, text):
    d = ImageDraw.Draw(im)
    for i, line in enumerate(text.split("\n")):
        y = 6 + 14 * i
        for dx, dy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
            d.text((6 + dx, y + dy), line, fill=(0, 0, 0))
        d.text((6, y), line, fill=(255, 255, 255))
    return im


def fmt(r):
    return f"hot% {r['hot']:.3f}  zmean {r['zmean']:.3f}  p99.9 {r['p999']:.1f}"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("src", nargs="?")
    ap.add_argument("--from", dest="f0", type=int)
    ap.add_argument("--to", dest="f1", type=int)
    ap.add_argument("--size", default="540x960", help="analysis size WxH (default 540x960)")
    ap.add_argument("--ref", help="supersampled reference frames of the same run")
    ap.add_argument("--out")
    ap.add_argument("--label", default="")
    ap.add_argument("--mc", action="store_true", help="motion-compensated (moving cameras; slower)")
    ap.add_argument("--scan")
    ap.add_argument("--win", type=int, default=30)
    ap.add_argument("--compare", nargs=2)
    ap.add_argument("--labels", nargs=2, default=["before", "after"])
    a = ap.parse_args()
    size = tuple(int(v) for v in a.size.split("x"))
    global MC
    MC = a.mc
    ref = list(read_dir(a.ref, size)) if a.ref else None

    if a.scan:
        prev = cur = None
        rows = []
        for t, fr in enumerate(read_video(a.scan, size=size, gray=True)):
            f = fr.astype(np.float32)
            if prev is not None:
                z = zigzag(prev, cur, f)
                rows.append((t - 1, float(z.mean()), float((z >= THR).mean() * 100)))
            prev, cur = cur, f
        csv = os.path.splitext(a.scan)[0] + "_flicker.csv"
        with open(csv, "w") as fh:
            fh.write("frame,zmean,hotpct\n")
            fh.writelines(f"{r[0]},{r[1]:.4f},{r[2]:.4f}\n" for r in rows)
        arr = np.array(rows)
        print(f"{len(rows)} frames  mean hot% {arr[:, 2].mean():.3f}  -> {csv}")
        for s in range(0, len(rows), a.win):
            w = arr[s:s + a.win]
            print(f"  f{int(w[0, 0]):5d}-{int(w[-1, 0]):5d}  hot% {w[:, 2].mean():.3f}  zmean {w[:, 1].mean():.3f}")
        return

    if a.compare:
        res = [analyse(list(read_dir(d, size)), ref) for d in a.compare]
        ims = [caption(heat_image(r), f"{lab}\n{fmt(r)}") for r, lab in zip(res, a.labels)]
        sheet = Image.new("RGB", (sum(i.width for i in ims), ims[0].height))
        x = 0
        for i in ims:
            sheet.paste(i, (x, 0)); x += i.width
        if a.out:
            sheet.save(a.out)
        for r, lab in zip(res, a.labels):
            print(f"{lab:>12}: {fmt(r)}")
        return

    if not a.src:
        ap.print_help(); return
    frames = list(read_dir(a.src, size)) if os.path.isdir(a.src) else list(read_video(a.src, a.f0, a.f1, size))
    r = analyse(frames, ref)
    print(f"{a.label or a.src}: {len(frames)} frames{' (excess over ref)' if ref else ''}  {fmt(r)}")
    if a.out:
        caption(heat_image(r), f"{a.label}\n{fmt(r)}").save(a.out)


if __name__ == "__main__":
    main()
