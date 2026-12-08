# Cut whole phrases out of an approved voiceover (no regeneration): word ranges from words.json are removed, the cut
# points are snapped to the real speech end / onset by an RMS scan, and a natural pause (sentence / comma) is put back.
# Writes the new wav + a shifted words.json (same format) + a cut map.
#   python cut_voice.py in.wav in_words.json out.wav out_words.json "45-50,57-66,..."
import json, sys
import numpy as np
from scipy.io import wavfile

src, wsrc, dst, wdst, spec = sys.argv[1:6]
sr, raw = wavfile.read(src)
scale = float(np.iinfo(raw.dtype).max + 1) if raw.dtype.kind == 'i' else 1.0
x = (raw.astype(np.float64) / scale)
x = x[:, None] if x.ndim == 1 else x
W = json.load(open(wsrc, encoding="utf-8"))
words = W["words"]
cuts = [tuple(int(v) for v in r.split("-")) for r in spec.split(",")]
# manual onset overrides "word_index=seconds" (where two words run together and the scan cannot find the gap)
OVR = [a.split("=") for a in sys.argv[6].split(",")] if len(sys.argv) > 6 else []
ONSET = {int(k): float(v) for k, v in OVR if not k.startswith("e")}       # "51=12.475": the kept word 51 starts here
END = {int(k[1:]): float(v) for k, v in OVR if k.startswith("e")}         # "e44=10.76": the kept word 44 ends here
del_idx = set(i for a, b in cuts for i in range(a, b + 1))

win = int(0.010 * sr)
env = np.sqrt(np.convolve((x ** 2).mean(1), np.ones(win) / win, mode="same"))
thr = max(1e-4, np.percentile(env, 99) * 0.02)

def speech_end(t):     # first time after the ASR end (searching -0.02..+0.40 s) where the level stays below thr for 90 ms
    i0, i1 = int((t - 0.02) * sr), int((t + 0.40) * sr)       # (90 ms: a stop closure inside a word, "direc|tor", is shorter)
    run = int(0.09 * sr)
    for i in range(max(i0, 0), min(i1, len(env) - run)):
        if env[i:i + run].max() < thr: return i / sr
    return t + 0.05
def speech_onset(t):   # last quiet point before the ASR start (searching -0.30..+0.06 s)
    i0, i1 = int((t - 0.30) * sr), int((t + 0.06) * sr)
    run = int(0.04 * sr)
    for i in range(min(i1, len(env)) - 1, max(i0, run), -1):
        if env[i - run:i].max() < thr: return i / sr
    return t - 0.05

pieces, mapping, t_out = [], [], 0.0
fade = int(0.012 * sr)
keep = [i for i in range(len(words)) if i not in del_idx]
# segments of consecutive kept words
segs, cur = [], [keep[0]]
for i in keep[1:]:
    if i == cur[-1] + 1: cur.append(i)
    else: segs.append(cur); cur = [i]
segs.append(cur)
new_words = []
for k, seg in enumerate(segs):
    a = 0.0 if k == 0 else (ONSET[seg[0]] if seg[0] in ONSET else speech_onset(words[seg[0]]["start"]) - 0.02)
    b = len(x) / sr if k == len(segs) - 1 else (END[seg[-1]] if seg[-1] in END else speech_end(words[seg[-1]]["end"]) + 0.02)
    y = x[int(a * sr):int(b * sr)].copy()
    if k > 0: y[:fade] *= np.linspace(0, 1, fade)[:, None]
    if k < len(segs) - 1: y[-fade:] *= np.linspace(1, 0, fade)[:, None]
    for i in seg:
        new_words.append({**words[i], "start": round(words[i]["start"] - a + t_out, 3), "end": round(words[i]["end"] - a + t_out, 3)})
    mapping.append({"src": [round(a, 3), round(b, 3)], "dst": round(t_out, 3)})
    pieces.append(y); t_out += len(y) / sr
    if k < len(segs) - 1:
        last = words[seg[-1]]["w"]
        pause = 0.36 if last.endswith((".", "?", "...")) else 0.28
        pieces.append(np.zeros((int(pause * sr), x.shape[1]))); t_out += pause
out = np.concatenate(pieces)
wavfile.write(dst, sr, (np.clip(out, -1, 1 - 1e-9) * 2147483648.0).astype(np.int32)[:, 0] if out.shape[1] == 1 else (np.clip(out, -1, 1 - 1e-9) * 2147483648.0).astype(np.int32))
json.dump({**{k: v for k, v in W.items() if k != "words"}, "words": new_words}, open(wdst, "w", encoding="utf-8"), indent=1)
json.dump({"cuts": cuts, "segments": mapping}, open(dst.replace(".wav", ".cutmap.json"), "w"), indent=1)
print(f"{len(x)/sr:.2f} s -> {len(out)/sr:.2f} s, {len(words)} -> {len(new_words)} words, thr {thr:.5f}")
print(" ".join(w["w"] for w in new_words))
