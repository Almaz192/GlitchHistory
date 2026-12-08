# Video 01 "Onoda" beats for the sound: every frame the sound syncs to comes from the edit itself. beats_onoda_dump.ts
# imports the same TS modules the render uses (timeline.ts word anchors, shots12 B, shots34_plan B / TRAV / CRANE /
# DOLLY, shots34 VANISH / REVEAL, overlays OV / DAYS_FREEZE / year changes, shots5 B5 / K5, reveal REVEAL_TIMES, the
# per-frame fire / rain / time-of-day / wind curves, the camera path and the walkers) and prints them as JSON; this
# module bundles it with the app's esbuild, runs it in node and caches the result in videos/01-onoda/audio/beats.json
# (re-dumped whenever a source file is newer than the cache). A new voice take or a re-timed shot moves the sound too.
#   python tools/audio/beats_onoda.py          -> beat table (frame, seconds)
#   python tools/audio/beats_onoda.py --dump   -> force a fresh dump first
import json
import math
import os
import subprocess
import sys
import tempfile
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
APP = os.path.join(ROOT, "app")
VID = os.path.join(ROOT, "videos", "01-onoda")
AUD = os.path.join(VID, "audio")
WORDS = os.path.join(VID, "voice", "words.json")
VOICE = os.path.join(VID, "voice", "voice.wav")
DUMP_TS = os.path.join(HERE, "beats_onoda_dump.ts")
CACHE = os.path.join(AUD, "beats.json")
SRC_DIRS = [os.path.join(APP, "src", "videos", "onoda"), os.path.join(APP, "src", "engine"), os.path.join(APP, "src", "cast3d"),
            os.path.join(APP, "src", "world")]
FPS = 30


def _newest_source():
    t = max(os.path.getmtime(DUMP_TS), os.path.getmtime(WORDS))
    for d in SRC_DIRS:
        for fn in os.listdir(d):
            if fn.endswith((".ts", ".tsx")):
                t = max(t, os.path.getmtime(os.path.join(d, fn)))
    return t


def dump(force=False):
    """(re)build beats.json from the edit; falls back to the cached file if node / esbuild are unavailable"""
    if not force and os.path.exists(CACHE) and os.path.getmtime(CACHE) >= _newest_source():
        return json.load(open(CACHE, encoding="utf-8"))
    esb = os.path.join(APP, "node_modules", ".bin", "esbuild.cmd" if os.name == "nt" else "esbuild")
    with tempfile.TemporaryDirectory() as td:
        out = os.path.join(td, "dump.cjs")
        try:
            subprocess.run([esb, DUMP_TS, "--bundle", "--platform=node", "--format=cjs", f"--outfile={out}", "--log-level=error"],
                           check=True, capture_output=True, text=True, cwd=APP)
            r = subprocess.run(["node", out], check=True, capture_output=True, text=True, cwd=APP)
        except (OSError, subprocess.CalledProcessError) as e:
            if os.path.exists(CACHE):
                print(f"beats_onoda: dump failed ({e}); using the cached {CACHE}", file=sys.stderr)
                return json.load(open(CACHE, encoding="utf-8"))
            raise
    d = json.loads(r.stdout.strip().splitlines()[-1])
    os.makedirs(AUD, exist_ok=True)
    json.dump(d, open(CACHE, "w", encoding="utf-8"))
    return d


class Beats:
    """B = all named beats (prefixed by owner: s12_*, s34_*, ov_*, s5_*, k5_*, rv_*, seg_*); fr = per-frame arrays;
    footfalls(); cam helpers (distance / pan of a world point from the camera at a frame)."""

    def __init__(self, force=False):
        d = self.d = dump(force)
        self.TOTAL = int(d["TOTAL"])
        self.DUR = self.TOTAL / FPS
        self.SEG = {k: int(v) for k, v in d["SEG"].items()}
        B = {}
        for pre, key in (("seg", "SEG"), ("s12", "B12"), ("s34", "B34"), ("trav", "TRAV"), ("crane", "CRANE"), ("dolly", "DOLLY"),
                         ("ov", "OV"), ("s5", "B5"), ("k5", "K5"), ("rv", "REVEAL_TIMES")):
            for k, v in d[key].items():
                if isinstance(v, (int, float)):
                    B[f"{pre}_{k}"] = int(v)
        B["vanish_a"], B["vanish_bc"] = int(d["VANISH"]["0"]), int(d["VANISH"]["1"])
        B["reveal_a"] = int(d["REVEAL"]["0"])
        for k in ("in", "out"):
            B[f"fam_{k}"] = int(d["FAM"][k])
        B["days_freeze"], B["rise0"], B["voice_end"] = int(d["DAYS_FREEZE"]), int(d["RISE0"]), int(d["VOICE_END"])
        self.B = B
        self.years = [int(x) for x in d["yearChanges"]]
        F = d["frames"]
        self.fr = {k: np.array(F[k], float) for k in ("fire", "rain", "tod", "wind", "night", "search", "famCall", "days", "daysS", "camFov")}
        self.cam_pos = np.array(F["camPos"], float)
        self.cam_look = np.array(F["camLook"], float)
        self.F = F
        self.words = json.load(open(WORDS, encoding="utf-8"))["words"]
        self.shots = [("s1 hook", 0, B["s12_land"]), ("s1 eyes", B["s12_land"], B["s12_cut"]), ("s2 beach 1944", B["s12_cut"], self.SEG["years"]),
                      ("s3 papers + family", self.SEG["years"], B["s34_tl0"]), ("s3 time-lapse", B["s34_tl0"], B["s34_flip"] + 4),
                      ("s3 news + path", B["s34_flip"] + 4, self.SEG["traveler"]), ("s4 traveler 1974", self.SEG["traveler"], self.SEG["lastOrder"]),
                      ("s5 last order", self.SEG["lastOrder"], B["rise0"]), ("s5 rise", B["rise0"], self.SEG["name"]),
                      ("s5 name + photo", self.SEG["name"], self.TOTAL)]

    # ---------------------------------------------------------------- camera geometry
    def cam_speed(self):
        """camera speed per frame (m/s)"""
        v = np.linalg.norm(np.diff(self.cam_pos, axis=0), axis=1) * FPS
        return np.concatenate([v, v[-1:]])

    def cam_height(self, ground):
        return self.cam_pos[:, 1] - ground

    def rel(self, f, p):
        """(distance m, pan -1..1, in-front 0..1) of world point p seen from the camera at frame f"""
        f = int(min(max(f, 0), self.TOTAL - 1))
        c, lk = self.cam_pos[f], self.cam_look[f]
        fwd = lk - c
        fwd = fwd / (np.linalg.norm(fwd) + 1e-9)
        right = np.cross(fwd, [0.0, 1.0, 0.0])
        right = right / (np.linalg.norm(right) + 1e-9)
        v = np.asarray(p, float) - c
        dist = float(np.linalg.norm(v))
        u = v / (dist + 1e-9)
        return dist, float(np.clip(np.dot(u, right) * 1.1, -1, 1)), float(max(0.0, np.dot(u, fwd)))

    # ---------------------------------------------------------------- walkers
    def footfalls(self, which, f0=0, f1=None, wmin=0.35):
        """heel strikes (fractional frame, weight 0..1, world pos) of a walk cycle sampled per frame.
        rig.ts walk: hip angle -22 sin(p), p = 2 pi t / period -> heel strikes at t = period/4 + k period/2."""
        per = float(self.d["WALK"]["period"])
        arr = self.F[{"traveler": "travWalk", "hero5": "hero5"}[which]]
        f1 = self.TOTAL if f1 is None else f1
        out = []
        for f in range(max(1, f0), min(f1, len(arr))):
            a, b = arr[f - 1], arr[f]
            if a is None or b is None:
                continue
            w = 1.0
            if which == "traveler":
                stop = self.B["trav_stop"]
                w = 1.0 - min(1.0, max(0.0, (f - (stop - 14)) / 16.0)) ** 2
            if which == "hero5" and f > self.B["k5_walkStop"] + 2:
                continue
            ta, tb = float(a["t"]), float(b["t"])
            if tb <= ta:
                continue
            ka, kb = math.floor((ta - per / 4) / (per / 2)), math.floor((tb - per / 4) / (per / 2))
            for k in range(ka + 1, kb + 1):
                tk = per / 4 + k * per / 2
                ff = (f - 1) + (tk - ta) / (tb - ta)
                if w >= wmin:
                    out.append((ff, w, np.array(b["pos"], float), k % 2))
        return out

    def speech(self):
        return [(float(w["start"]), float(w["end"])) for w in self.words]


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:  # noqa
        pass
    bt = Beats(force="--dump" in sys.argv)
    print(f"TOTAL {bt.TOTAL} frames = {bt.DUR:.3f} s")
    for k, v in sorted(bt.B.items(), key=lambda kv: kv[1]):
        print(f"  {v:5d}  {v / FPS:7.3f}  {k}")
    print("year changes:", bt.years)
    for w in ("traveler", "hero5"):
        ff = bt.footfalls(w)
        print(f"footfalls {w}: {len(ff)}: " + " ".join(f"{x[0]:.1f}" for x in ff))


if __name__ == "__main__":
    main()
