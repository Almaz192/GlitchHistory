# Video 04 "Struck Seven Times" beats for the sound (pattern of beats_yama.py, simplified). beats_lightning_dump.ts imports
# the same TS modules the render uses (timeline.ts SEG / W / TOTAL, the Gh04 shot table, the exported beat tables of the
# shot files) and prints them as JSON; this module bundles it with the app's esbuild, runs it in node and caches the result
# in videos/04-lightning/audio/beats.json (re-dumped whenever a source file is newer than the cache).
# Robust while the edit is being built: if the full bundle fails, every module is tried alone and only the ones that build
# are kept; if even that fails, the core dump (timeline only). Cues use beat(name, default): the edit's own beat if exported,
# else the word-anchored default - so the sound always builds.
#   python tools/audio/beats_lightning.py [--dump]   -> prints the beat table
import json
import os
import re
import subprocess
import sys
import tempfile
import unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
APP = os.path.join(ROOT, "app")
VID = os.path.join(ROOT, "videos", "04-lightning")
AUD = os.path.join(VID, "audio")
WORDS = os.path.join(VID, "voice", "words.json")
VOICE = os.path.join(VID, "voice", "voice.wav")
DUMP_TS = os.path.join(HERE, "beats_lightning_dump.ts")
CACHE = os.path.join(AUD, "beats.json")
LDIR = os.path.join(APP, "src", "videos", "lightning")
SRC_DIRS = [LDIR, os.path.join(APP, "src", "engine"), os.path.join(APP, "src", "world", "storm")]
MOD_NAMES = ["shots2_tower", "shots3_truck", "shots4_yard", "shots5a_office", "shots9_pond", "reveal", "overlays"]
FPS = 30


def _newest_source():
    t = max(os.path.getmtime(DUMP_TS), os.path.getmtime(WORDS))
    for d in SRC_DIRS:
        for base, _dirs, files in os.walk(d):
            for fn in files:
                if fn.endswith((".ts", ".tsx")) and not fn.startswith(("test", "faceTest")):
                    t = max(t, os.path.getmtime(os.path.join(base, fn)))
    return t


def _req(name):
    return f'require("../../app/src/videos/lightning/{name}")'


def _source(mods, gh):
    src = open(DUMP_TS, encoding="utf-8").read()
    src = src.replace("/*@MODS@*/", "\n  ".join(f'{m}: load("{m}", () => {_req(m)}),' for m in mods))
    src = src.replace("/*@GH@*/ null", f'load("Gh04", () => {_req("Gh04")})' if gh else "null")
    return src


def _esb():
    return os.path.join(APP, "node_modules", ".bin", "esbuild.cmd" if os.name == "nt" else "esbuild")


def _bundle(td, src, out="dump.cjs"):
    o = os.path.join(td, out)
    subprocess.run([_esb(), "--bundle", "--platform=node", "--format=cjs", f"--outfile={o}", "--log-level=error", "--loader=ts",
                    "--loader:.png=dataurl", "--loader:.jpg=dataurl", "--loader:.ttf=dataurl", "--loader:.glb=dataurl", "--loader:.wav=dataurl",
                    "--loader:.mp3=dataurl", "--loader:.json=json", f"--sourcefile={DUMP_TS}"],
                   check=True, capture_output=True, text=True, cwd=HERE, input=src)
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
    if not force and os.path.exists(CACHE) and os.path.getmtime(CACHE) >= _newest_source():
        return json.load(open(CACHE, encoding="utf-8"))
    print("beats_lightning: dumping the edit (esbuild + node) ...", file=sys.stderr, flush=True)
    d = None
    with tempfile.TemporaryDirectory() as td:
        for label, mods, gh in (("full", MOD_NAMES, True), ("modules", None, False), ("core", [], False)):
            try:
                if mods is None:
                    mods = [m for m in MOD_NAMES if _builds(td, m)]
                    print(f"beats_lightning: modules that build: {', '.join(mods) or '-'}", file=sys.stderr)
                d = _node(_bundle(td, _source(mods, gh)))
                d["mode"] = label
                break
            except (OSError, subprocess.CalledProcessError) as e:
                msg = (getattr(e, "stderr", "") or str(e)).strip().replace("\n", " ")[:300]
                print(f"beats_lightning: {label} dump failed: {msg}", file=sys.stderr)
        if d is None:
            if os.path.exists(CACHE):
                print("beats_lightning: using the cached beats.json", file=sys.stderr)
                return json.load(open(CACHE, encoding="utf-8"))
            raise RuntimeError("beats_lightning: no dump possible")
    os.makedirs(AUD, exist_ok=True)
    json.dump(d, open(CACHE, "w", encoding="utf-8"))
    return d


_NORM = re.compile(r"[^\w]|_", re.UNICODE)
_ANCHOR = re.compile(r"^(?:@(-?\d+(?:\.\d+)?)|([^#>@]+?)(?:#(\d+))?(>)?)\s*([+-]\s*\d+)?$")


def norm(w):
    return _NORM.sub("", unicodedata.normalize("NFKD", w).lower())


class Beats:
    """B = all named beats: seg_* (SEG), w_* (W), tables as <module>.<TABLE> -> '<table lower>_<key>' (b2_hit, t5_flash, b9_hit,
    reveal REVEAL_TIMES -> rv_*), scalars lower-case (arc, tree_hit, yard_strike, office_strike, office_jump);
    at("word#2+4") = word anchors (the makeTimeline of timeline.ts); beat(name, default) = a beat if the edit exports it, else
    the default (an anchor string or a frame number)."""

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
            tname = name.split(".", 1)[1]
            if name.endswith(".LABELS"):
                continue
            if not tab or max(abs(v) for v in tab.values()) < 2:
                continue
            pre = "rv" if tname == "REVEAL_TIMES" else tname.lower()
            for k, v in tab.items():
                B[f"{pre}_{k.lower()}"] = int(round(v))
        for k, v in d.get("scalars", {}).items():
            B[k.lower()] = int(round(v))
        B["voice_end"] = int(d["VOICE_END"])
        self.B = B
        self.shots = [(s[0], int(s[1]), int(s[2]), int(s[3])) for s in d.get("shots", [])]

    # word anchors (= engine/words.ts makeTimeline)
    def at(self, a):
        if isinstance(a, (int, float)):
            return int(a)
        m = _ANCHOR.match(a.strip())
        if not m:
            raise ValueError(f"bad anchor {a!r}")
        off = int(m.group(5).replace(" ", "")) if m.group(5) else 0
        if m.group(1) is not None:
            return int(round(float(m.group(1)) * FPS)) + off
        word, k, end = norm(m.group(2)), int(m.group(3) or 1), bool(m.group(4))
        lst = self._index.get(word, [])
        if not lst or k > len(lst):
            raise KeyError(f"word {a!r} not in words.json")
        w = lst[k - 1]
        return int(round((w["end"] if end else w["start"]) * FPS)) + off

    def beat(self, name, default):
        v = self.B.get(name)
        return int(v) if v is not None else self.at(default)


if __name__ == "__main__":
    bt = Beats(force="--dump" in sys.argv)
    print(f"mode={bt.mode} TOTAL={bt.TOTAL} ({bt.DUR:.2f}s) errors={bt.errors}")
    for k in sorted(bt.B, key=lambda k: bt.B[k]):
        print(f"{bt.B[k]:6d} {bt.B[k]/FPS:7.2f}s  {k}")
    print("shots:", bt.shots)
