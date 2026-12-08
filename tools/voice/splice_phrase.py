# Replace one phrase (word index range in words.json) of a voiceover with a new take (wav + its aligned words.json).
# Cut points snap to the real speech edges (same RMS scan as cut_voice.py); the new take is level-matched to the
# replaced phrase (RMS over speech), joined with short fades; everything after is shifted. Writes wav + words.json.
#   python splice_phrase.py voice.wav words.json first_idx last_idx take.wav take_words.json out.wav out_words.json
import json, sys
import numpy as np
from scipy.io import wavfile

def load(p):
    sr, raw = wavfile.read(p)
    sc = float(np.iinfo(raw.dtype).max + 1) if raw.dtype.kind == "i" else 1.0
    x = raw.astype(np.float64) / sc
    return sr, (x if x.ndim == 1 else x.mean(1))

vin, win, i0, i1, tin, twin, vout, wout = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5], sys.argv[6], sys.argv[7], sys.argv[8]
sr, x = load(vin); sr2, y = load(tin)
assert sr == sr2, "sample rates differ"
W = json.load(open(win, encoding="utf-8")); words = W["words"]
TW = json.load(open(twin, encoding="utf-8"))["words"]
env = lambda s: np.sqrt(np.convolve(s ** 2, np.ones(int(0.01 * sr)) / int(0.01 * sr), mode="same"))
ex, ey = env(x), env(y)
thr = max(1e-4, np.percentile(ex, 99) * 0.02)
def quiet_before(e, t, back=0.3):   # last point before t with 40 ms of quiet
    run = int(0.04 * sr)
    for i in range(int(t * sr), max(int((t - back) * sr), run), -1):
        if e[i - run:i].max() < thr: return i / sr
    return t - 0.03
def quiet_after(e, t, fwd=0.4):     # first point after t with 90 ms of quiet
    run = int(0.09 * sr)
    for i in range(int((t - 0.02) * sr), min(int((t + fwd) * sr), len(e) - run)):
        if e[i:i + run].max() < thr: return i / sr
    return t + 0.05
a = quiet_before(ex, words[i0]["start"] + 0.02) - 0.01
b = quiet_after(ex, words[i1]["end"]) + 0.01
ya = max(0.0, quiet_before(ey, TW[0]["start"] + 0.02) - 0.01)
yb = min(len(y) / sr, quiet_after(ey, TW[-1]["end"]) + 0.01)
seg = y[int(ya * sr):int(yb * sr)].copy()
old = x[int(a * sr):int(b * sr)]
sp = lambda s, e: s[e > thr]
g = np.sqrt(np.mean(sp(old, env(old)) ** 2)) / max(1e-9, np.sqrt(np.mean(sp(seg, env(seg)) ** 2)))
seg *= g
f = int(0.008 * sr); seg[:f] *= np.linspace(0, 1, f); seg[-f:] *= np.linspace(1, 0, f)
out = np.concatenate([x[:int(a * sr)], seg, x[int(b * sr):]])
shift = len(seg) / sr - (b - a)
new = []
for i, w in enumerate(words):
    if i < i0: new.append(w)
    elif i == i0:
        for t in TW: new.append({"w": t["w"], "start": round(a + t["start"] - ya, 3), "end": round(a + t["end"] - ya, 3)})
    elif i > i1: new.append({**w, "start": round(w["start"] + shift, 3), "end": round(w["end"] + shift, 3)})
wavfile.write(vout, sr, (np.clip(out, -1, 1 - 1e-9) * 2147483648.0).astype(np.int32))
json.dump({**{k: v for k, v in W.items() if k != "words"}, "words": new}, open(wout, "w", encoding="utf-8"), indent=1)
print(f"replaced [{a:.3f}, {b:.3f}] ({b-a:.2f} s) with {len(seg)/sr:.2f} s take (gain {20*np.log10(g):+.1f} dB); total {len(out)/sr:.2f} s")
