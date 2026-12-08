# Video 03 "Yamaguchi" beats for the sound: every frame the sound syncs to comes from the edit itself (copied from
# beats_mona.py). beats_yama_dump.ts imports the same TS modules the render uses (timeline.ts SEG / W / word anchors, the
# Gh03 shot table, the beat tables HOOK (shotsA), BB (shotsB_bureau), BR (shotsB_river), CB (shotsC_beats), END
# (shotsA_end), REVEAL_TIMES (reveal), the date keys (overlays), the camera of every frame and every walking Person of
# every shot) and prints them as JSON; this module bundles it with the app's esbuild, runs it in node and caches the
# result in videos/03-yamaguchi/audio/beats.json (re-dumped whenever a source file is newer than the cache).
# Robust while the edit is being built: the module list of the dump is filled here with every yamaguchi module that
# bundles; if the full bundle fails, each module is tried on its own and only the ones that build are kept; if even that
# fails, the core dump (timeline.ts only) - every cue then falls back to its word anchor.
#   python tools/audio/beats_yama.py          -> beat table (frame, seconds) + footfalls per shot
#   python tools/audio/beats_yama.py --dump   -> force a fresh dump first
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
VID = os.path.join(ROOT, "videos", "03-yamaguchi")
AUD = os.path.join(VID, "audio")
WORDS = os.path.join(VID, "voice", "words.json")
VOICE = os.path.join(APP, "public", "audio", "yamaguchi", "voice.wav")
DUMP_TS = os.path.join(HERE, "beats_yama_dump.ts")
CACHE = os.path.join(AUD, "beats.json")
YDIR = os.path.join(APP, "src", "videos", "yamaguchi")
SRC_DIRS = [YDIR, os.path.join(APP, "src", "engine"), os.path.join(APP, "src", "cast3d"), os.path.join(APP, "src", "world", "yama")]
SKIP = {"timeline", "Gh03", "Captions", "placeholder"}
PARTS = [("shotsA", "shotsAHook"), ("shotsB", "shotsBShots"), ("shotsC", "shotsCShots"), ("shotsA_end", "shotsAEnd")]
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


CORE_TS = (  # fallback entry while the edit does not build at all: the timeline only
    'import { SEG, W, TOTAL, VOICE_END, FPS } from "../../app/src/videos/yamaguchi/timeline";\n'
    'console.log(JSON.stringify({ FPS, SEG, W, TOTAL, VOICE_END, errors: ["core dump only: the edit did not build"], shotSource: "none",'
    ' mods: [], shots: [], tables: {}, scalars: {}, DATE_KEYS: [], WALK: { period: 1.05, speed: 0.78 }, frames: null }));\n')


def _req(name):
    return f'require("../../app/src/videos/yamaguchi/{name}")'


def _source(mods, gh, parts):
    src = open(DUMP_TS, encoding="utf-8").read()
    src = src.replace("/*@MODS@*/", "\n  ".join(f'{m}: load("{m}", () => {_req(m)}),' for m in mods))
    src = src.replace("/*@GH@*/ null", f'load("Gh03", () => {_req("Gh03")})' if gh else "null")
    src = src.replace("/*@PARTS@*/", "\n  ".join(f'["{p}", () => ({_req(p)}.{fn} as () => ShotT[])()],' for p, fn in parts))
    return src


def _esb():
    return os.path.join(APP, "node_modules", ".bin", "esbuild.cmd" if os.name == "nt" else "esbuild")


def _bundle(td, src, out="dump.cjs"):
    o = os.path.join(td, out)
    subprocess.run([_esb(), "--bundle", "--platform=node", "--format=cjs", f"--outfile={o}", "--log-level=error", "--loader=ts",
                    f"--sourcefile={DUMP_TS}"], check=True, capture_output=True, text=True, cwd=HERE, input=src)
    return o


def _node(o):
    r = subprocess.run(["node", o], check=True, capture_output=True, text=True, cwd=APP, encoding="utf-8")
    return json.loads(r.stdout.strip().splitlines()[-1])


def _builds(td, name):
    try:
        _bundle(td, f"{_req(name)};\n", f"probe_{name}.cjs")
        return True
    except subprocess.CalledProcessError:
        return False


def dump(force=False):
    """(re)build beats.json from the edit: the full dump (shots, beat tables, camera, walkers, dates) with every module
    that builds; the core dump (timeline only) if nothing builds; the cached file if node / esbuild are unavailable."""
    if not force and os.path.exists(CACHE) and os.path.getmtime(CACHE) >= _newest_source():
        return json.load(open(CACHE, encoding="utf-8"))
    mods = sorted(os.path.splitext(f)[0] for f in os.listdir(YDIR) if f.endswith((".ts", ".tsx")) and os.path.splitext(f)[0] not in SKIP)
    print(f"beats_yama: dumping the edit ({len(mods)} modules; esbuild + node, ~1-2 min) ...", file=sys.stderr, flush=True)
    d = None
    with tempfile.TemporaryDirectory() as td:
        try:
            d = _node(_bundle(td, _source(mods, True, [])))
            d["mode"] = "full"
        except (OSError, subprocess.CalledProcessError) as e:
            msg = "; ".join(l.strip() for l in (getattr(e, "stderr", "") or "").splitlines() if "ERROR" in l or "rror:" in l)[:600]
            print(f"beats_yama: the full dump failed (edit mid-build?): {msg}", file=sys.stderr)
            ok = [m for m in mods if _builds(td, m)]
            gh = _builds(td, "Gh03")
            parts = [(p, fn) for p, fn in PARTS if p in ok]
            print(f"beats_yama: modules that build: {', '.join(ok)}; Gh03 {'ok' if gh else 'no'}", file=sys.stderr)
            try:
                d = _node(_bundle(td, _source(ok, gh, parts)))
                d["mode"] = "partial"
                d["errors"].append(f"full bundle failed ({msg[:200]}); left out: {', '.join(m for m in mods if m not in ok) or '-'}")
            except (OSError, subprocess.CalledProcessError) as e2:
                try:
                    d = _node(_bundle(td, CORE_TS))
                    d["mode"] = "core"
                    d["errors"].append(msg.strip().replace("\n", " ")[:400])
                except (OSError, subprocess.CalledProcessError) as e3:
                    if os.path.exists(CACHE):
                        print(f"beats_yama: dump failed ({e3}); using the cached {CACHE}", file=sys.stderr)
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
    """B = all named beats (prefix = the exporting table, lower case: seg_*, w_*, hook_*, bb_*, br_*, cb_*, end_*, rv_*
    (REVEAL_TIMES) + scalars); at("word#2+4") = the word anchors of timeline.ts (works even when only the core dump
    built); beat(name, default) = a beat if the edit exports it, else the word-anchored default; shots = [(id, a, b,
    xfade)]; span(prefix, default) = [from, to) of the shots whose id starts with prefix; cam helpers; footfalls."""

    PREFIX = {"REVEAL_TIMES": "rv"}

    def __init__(self, force=False):
        d = self.d = dump(force)
        self.mode = d.get("mode", "full")
        self.errors = d.get("errors", [])
        self.TOTAL = int(d["TOTAL"])
        self.DUR = self.TOTAL / FPS
        self.SEG = {k: int(v) for k, v in d["SEG"].items()}
        self.W = {k: int(v) for k, v in d.get("W", {}).items()}
        self.words = json.load(open(WORDS, encoding="utf-8"))["words"]
        self._index = {}
        for w in self.words:
            self._index.setdefault(norm(w["w"]), []).append(w)
        B = {f"seg_{k}": v for k, v in self.SEG.items()}
        B.update({f"w_{k}": v for k, v in self.W.items()})
        for name, tab in d.get("tables", {}).items():
            if name in ("SEG", "W") or not tab or max(abs(v) for v in tab.values()) < 2:
                continue                                       # grades / material tables, not frames
            pre = self.PREFIX.get(name, name.lower())
            for k, v in tab.items():
                B[f"{pre}_{k}"] = int(round(v))
        for k, v in d.get("scalars", {}).items():
            B[k.lower()] = int(round(v))
        B["voice_end"] = int(d["VOICE_END"])
        self.B = B
        self.shots = [(s[0], int(s[1]), int(s[2]), int(s[3])) for s in d.get("shots", [])]
        self.shot = {s[0]: (s[1], s[2]) for s in self.shots}
        self.date_keys = [(int(a), y) for a, y in d.get("DATE_KEYS", [])]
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
        S = self.SEG
        self.scenes = [("1-2 hook", 0, S["bureau"]), ("3 bureau", S["bureau"], S["walk"]), ("4 street", S["walk"], S["turn"]),
                       ("5 turn/flash", S["turn"], S["bomb"]), ("6 bomb", S["bomb"], S["train"]), ("7 train", S["train"], S["ninth"]),
                       ("8 nagasaki", S["ninth"], S["boss"]), ("9 boss", S["boss"], S["window"]), ("10 flash 2", S["window"], S["second"]),
                       ("11 second", S["second"], S["rhyme"]), ("12 rhyme", S["rhyme"], S["name"]), ("13 name", S["name"], self.TOTAL)]

    # ---------------------------------------------------------------- word anchors (= engine/words.ts makeTimeline)
    def at(self, a):
        if isinstance(a, (int, float, np.integer)):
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

    def beat(self, name, default, off=0):
        """a beat exported by the edit (+ off), else the word-anchored default (an anchor string or a frame)"""
        if name in self.B:
            return self.B[name] + off
        return self.at(default)

    def span(self, prefix, default):
        """[from, to) covered by the shots whose id starts with prefix (the shot table), else default (a, b)"""
        sp = [(a, b) for s, a, b, _x in self.shots if s.startswith(prefix)]
        return (min(a for a, b in sp), max(b for a, b in sp)) if sp else tuple(int(x) for x in default)

    def date_changes(self):
        """[(frame, new date label or None)] for every change of the date label after frame 0"""
        ds = self.F.get("dates")
        if ds and any(ds):
            return [(f, ds[f]) for f in range(1, self.TOTAL) if ds[f] != ds[f - 1]]
        return [(f, y) for f, y in self.date_keys if f > 0]

    # ---------------------------------------------------------------- camera geometry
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
    print(f"TOTAL {bt.TOTAL} frames = {bt.DUR:.3f} s, dump mode {bt.mode}, modules {', '.join(bt.d.get('mods', []))}")
    for e in bt.errors:
        print("  ! " + e)
    for k, v in sorted(bt.B.items(), key=lambda kv: kv[1]):
        print(f"  {v:5d}  {v / FPS:7.3f}  {k}")
    print("shots:", " ".join(f"{s}[{a},{b})x{x}" for s, a, b, x in bt.shots) or "(none: core dump)")
    print("date changes:", bt.date_changes())
    for s, a, b, x in bt.shots:
        ks = bt.walker_keys(s)
        if ks:
            ff = bt.footfalls(s)
            print(f"footfalls {s}: {len(ff)} from {len(ks)} walkers ({', '.join(ks[:6])}{'...' if len(ks) > 6 else ''}): "
                  + " ".join(f"{x[0]:.0f}" for x in ff[:40]))


if __name__ == "__main__":
    main()
