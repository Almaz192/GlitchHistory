# Video 02 "Mona Lisa" beats for the sound: every frame the sound syncs to comes from the edit itself.
# beats_mona_dump.ts imports the same TS modules the render uses (timeline.ts SEG / word anchors, the shot table of
# Gh02.tsx, the beat tables of shotsA_* (H, S2-S6), shotsB_* (BA, BT, BR), shotsC_beats (BC, SC), reveal REVEAL_TIMES,
# the year keys, the camera of every frame and every walking Person of every shot) and prints them as JSON; this module
# bundles it with the app's esbuild, runs it in node and caches the result in videos/02-monalisa/audio/beats.json
# (re-dumped whenever a source file is newer than the cache). A new voice take or a re-timed shot moves the sound too.
#   python tools/audio/beats_mona.py          -> beat table (frame, seconds) + footfalls per shot
#   python tools/audio/beats_mona.py --dump   -> force a fresh dump first
import json
import math
import os
import subprocess
import sys
import re
import tempfile
import unicodedata
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
APP = os.path.join(ROOT, "app")
VID = os.path.join(ROOT, "videos", "02-monalisa")
AUD = os.path.join(VID, "audio")
WORDS = os.path.join(VID, "voice", "words.json")
VOICE = os.path.join(VID, "voice", "voice.wav")
DUMP_TS = os.path.join(HERE, "beats_mona_dump.ts")
CACHE = os.path.join(AUD, "beats.json")
SRC_DIRS = [os.path.join(APP, "src", "videos", "monalisa"), os.path.join(APP, "src", "engine"), os.path.join(APP, "src", "cast3d"),
            os.path.join(APP, "src", "world")]
FPS = 30


def _newest_source():
    t = max(os.path.getmtime(DUMP_TS), os.path.getmtime(WORDS))
    for d in SRC_DIRS:
        for base, _dirs, files in os.walk(d):
            if ".probe" in base:
                continue
            for fn in files:
                if fn.endswith((".ts", ".tsx")):
                    t = max(t, os.path.getmtime(os.path.join(base, fn)))
    return t


CORE_TS = (  # fallback entry while a shot file is mid-rebuild and the full bundle does not build: the timeline only
    'import { SEG, TOTAL, VOICE_END, FPS } from "../../app/src/videos/monalisa/timeline";\n'
    'console.log(JSON.stringify({ FPS, SEG, TOTAL, VOICE_END, errors: ["core dump only: the full edit did not build"], shotSource: "none",'
    ' shots: [], tables: {}, scalars: {}, YEAR_KEYS: [], WALK: { period: 1.05, speed: 0.78 }, frames: null }));\n')


def _run(esb, td, entry=None, stdin=None):
    out = os.path.join(td, "dump.cjs")
    args = [esb] + ([entry] if entry else []) + ["--bundle", "--platform=node", "--format=cjs", f"--outfile={out}", "--log-level=error"]
    if stdin is not None:
        args += ["--loader=ts", f"--sourcefile={DUMP_TS}"]
    subprocess.run(args, check=True, capture_output=True, text=True, cwd=HERE if stdin is not None else APP, input=stdin)
    r = subprocess.run(["node", out], check=True, capture_output=True, text=True, cwd=APP, encoding="utf-8")
    return json.loads(r.stdout.strip().splitlines()[-1])


def dump(force=False):
    """(re)build beats.json from the edit. Full dump (shots, beat tables, camera, walkers); if the edit does not build
    (a shot file mid-rebuild) the core dump (timeline.ts only: SEG / TOTAL, every other beat then comes from the words);
    the cached file if node / esbuild are unavailable."""
    if not force and os.path.exists(CACHE) and os.path.getmtime(CACHE) >= _newest_source():
        return json.load(open(CACHE, encoding="utf-8"))
    esb = os.path.join(APP, "node_modules", ".bin", "esbuild.cmd" if os.name == "nt" else "esbuild")
    print("beats_mona: dumping the edit (esbuild + node, ~1-2 min) ...", file=sys.stderr, flush=True)
    d = None
    with tempfile.TemporaryDirectory() as td:
        try:
            d = _run(esb, td, DUMP_TS)
            d["mode"] = "full"
        except (OSError, subprocess.CalledProcessError) as e:
            msg = "; ".join(l.strip() for l in (getattr(e, "stderr", "") or "").splitlines() if "ERROR" in l or "rror:" in l)[:600]
            print(f"beats_mona: the full dump failed (edit mid-rebuild?): {msg}", file=sys.stderr)
            try:
                d = _run(esb, td, None, CORE_TS)
                d["mode"] = "core"
                d["errors"].append(msg.strip().replace("\n", " ")[:400])
            except (OSError, subprocess.CalledProcessError) as e2:
                if os.path.exists(CACHE):
                    print(f"beats_mona: dump failed ({e2}); using the cached {CACHE}", file=sys.stderr)
                    return json.load(open(CACHE, encoding="utf-8"))
                raise
    os.makedirs(AUD, exist_ok=True)
    json.dump(d, open(CACHE, "w", encoding="utf-8"))
    return d


_NORM = re.compile(r"[^\w]|_", re.UNICODE)
_ANCHOR = re.compile(r"^(?:@(-?\d+(?:\.\d+)?)|([^#>@]+?)(?:#(\d+))?(>)?)\s*([+-]\s*\d+)?$")


def norm(w):
    return _NORM.sub("", unicodedata.normalize("NFKD", w).lower())


class Beats:
    """B = all named beats (prefix = the exporting table, lower case: seg_*, h_*, s2_*, ba_*, bt_*, bc_*, sc_*, rv_* (REVEAL_TIMES),
    + scalars like impact); at("word#2+4") = the word anchors of timeline.ts (works even when only the core dump built);
    beat(name, default) = a beat if the edit exports it, else the word-anchored default; shots = [(id, a, b, xfade)];
    cam helpers (distance / pan of a world point from the camera at a frame); footfalls of every walker."""

    PREFIX = {"REVEAL_TIMES": "rv", "BTRIP": "bt"}

    def __init__(self, force=False):
        d = self.d = dump(force)
        self.mode = d.get("mode", "full")
        self.errors = d.get("errors", [])
        self.TOTAL = int(d["TOTAL"])
        self.DUR = self.TOTAL / FPS
        self.SEG = {k: int(v) for k, v in d["SEG"].items()}
        self.words = json.load(open(WORDS, encoding="utf-8"))["words"]
        self._index = {}
        for w in self.words:
            self._index.setdefault(norm(w["w"]), []).append(w)
        B = {f"seg_{k}": v for k, v in self.SEG.items()}
        for name, tab in d.get("tables", {}).items():
            pre = self.PREFIX.get(name, name.lower())
            for k, v in tab.items():
                B[f"{pre}_{k}"] = int(round(v))
        for k, v in d.get("scalars", {}).items():
            B[{"IMPACT_F": "impact"}.get(k, k.lower())] = int(round(v))
        B["voice_end"] = int(d["VOICE_END"])
        self.B = B
        self.shots = [(s[0], int(s[1]), int(s[2]), int(s[3])) for s in d.get("shots", [])]
        self.shot = {s[0]: (s[1], s[2]) for s in self.shots}
        self.year_keys = [(int(a), y) for a, y in d.get("YEAR_KEYS", [])]
        F = d.get("frames") or {}
        self.F = F
        cams = F.get("cam") or [None] * self.TOTAL
        P, L = [], []
        last = ([0.0, 1.6, 4.0], [0.0, 1.4, 0.0])
        for c in cams:
            if c:
                last = (c[0], c[1])
            P.append(last[0])
            L.append(last[1])
        self.cam_pos, self.cam_look = np.array(P, float), np.array(L, float)
        self.shot_at = [(s[0] if s else None) for s in (F.get("shot") or [[None, 0]] * self.TOTAL)]
        self.walkers = F.get("walkers") or [[] for _ in range(self.TOTAL)]
        era = F.get("era")
        if era is None:
            e0, e1 = self.at("so#2") + 4, self.at("beginning") + 10
            u = np.clip((np.arange(self.TOTAL) - e0) / max(1, e1 - e0), 0, 1)
            era = u * u * (3 - 2 * u)
        self.era = np.array(era, float)
        pr = self.SEG.get("prison", self.SEG["twist"])
        self.scenes = [("1 hook", 0, self.SEG["theft"]), ("2 theft", self.SEG["theft"], self.SEG["chase"]), ("3 chase", self.SEG["chase"], self.SEG["trunk"]),
                       ("4 trunk", self.SEG["trunk"], self.SEG["trap"]), ("5 florence", self.SEG["trap"], pr), ("6 prison", pr, self.SEG["twist"]),
                       ("7 twist", self.SEG["twist"], self.SEG["name"]), ("8 name", self.SEG["name"], self.SEG["cliff"]), ("8b 2025", self.SEG["cliff"], self.TOTAL)]

    # ---------------------------------------------------------------- word anchors (= engine/words.ts makeTimeline)
    def at(self, a):
        if isinstance(a, (int, float)):
            return int(a)
        m = _ANCHOR.match(a.strip())
        if not m:
            raise ValueError(f"bad anchor {a!r}")
        off = int(m.group(5).replace(" ", "")) if m.group(5) else 0
        if m.group(1) is not None:
            return int(round(float(m.group(1)) * FPS)) + off
        k, n = norm(m.group(2)), int(m.group(3) or 1)
        lst = self._index.get(k, [])
        if not 1 <= n <= len(lst):
            raise KeyError(f"words: {a!r} not found ({len(lst)} occurrence(s) of {k!r})")
        w = lst[n - 1]
        return int(round((w["end"] if m.group(4) else w["start"]) * FPS)) + off

    def beat(self, name, default):
        """a beat exported by the edit, else the word-anchored default (an anchor string or a frame)"""
        if name in self.B:
            return self.B[name]
        return self.at(default)

    def year_changes(self):
        """[(frame, new year or None)] for every change of the year label after frame 0"""
        ys = self.F.get("years")
        if ys:
            return [(f, ys[f]) for f in range(1, self.TOTAL) if ys[f] != ys[f - 1]]
        return [(f, y) for f, y in self.year_keys if f > 0]

    # ---------------------------------------------------------------- camera geometry
    def cam_speed(self):
        v = np.linalg.norm(np.diff(self.cam_pos, axis=0), axis=1) * FPS
        v[v > 60] = 0
        return np.concatenate([v, v[-1:]])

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
    def walker_keys(self, shot):
        if shot not in self.shot:
            return []
        a, b = self.shot[shot]
        keys = []
        for f in range(a, b):
            for w in self.walkers[f]:
                if w["key"] not in keys:
                    keys.append(w["key"])
        return keys

    def footfalls(self, shot, key=None, wmin=0.35, f0=None, f1=None):
        """heel strikes [(fractional frame, weight 0..1, world pos, side, key)] of the walkers of one shot (all, or one key).
        rig.ts walk: hip angle -22 sin(p), p = 2 pi t / period -> heel strikes at t = period/4 + k period/2."""
        if shot not in self.shot:
            return []
        per = float(self.d.get("WALK", {}).get("period", 1.05))
        a, b = self.shot[shot]
        a, b = max(a, f0 if f0 is not None else a), min(b, f1 if f1 is not None else b)
        out = []
        for k in ([key] if key else self.walker_keys(shot)):
            prev = None
            for f in range(a, b):
                cur = next((w for w in self.walkers[f] if w["key"] == k), None)
                if prev is not None and cur is not None:
                    ta, tb = float(prev["t"]), float(cur["t"])
                    if 0 < tb - ta < 0.25:
                        ka, kb = math.floor((ta - per / 4) / (per / 2)), math.floor((tb - per / 4) / (per / 2))
                        for j in range(ka + 1, kb + 1):
                            tk = per / 4 + j * per / 2
                            ff = (f - 1) + (tk - ta) / (tb - ta)
                            wgt = min(float(prev["w"]), float(cur["w"]))
                            if wgt >= wmin:
                                out.append((ff, wgt, np.array(cur["pos"], float), j % 2, k))
                prev = cur
        return sorted(out, key=lambda x: x[0])

    def speech(self):
        return [(float(w["start"]), float(w["end"])) for w in self.words]


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:  # noqa
        pass
    bt = Beats(force="--dump" in sys.argv)
    print(f"TOTAL {bt.TOTAL} frames = {bt.DUR:.3f} s, dump mode {bt.mode}")
    for e in bt.errors:
        print("  ! " + e)
    for k, v in sorted(bt.B.items(), key=lambda kv: kv[1]):
        print(f"  {v:5d}  {v / FPS:7.3f}  {k}")
    print("shots:", " ".join(f"{s}[{a},{b})x{x}" for s, a, b, x in bt.shots) or "(none: core dump)")
    print("year changes:", bt.year_changes())
    for s, a, b, x in bt.shots:
        ks = bt.walker_keys(s)
        if ks:
            ff = bt.footfalls(s)
            print(f"footfalls {s}: {len(ff)} from {len(ks)} walkers ({', '.join(ks[:6])}{'...' if len(ks) > 6 else ''})")


if __name__ == "__main__":
    main()
