# Video 04 "Struck Seven Times" music: ALL ORIGINAL, synthesized here (the voices are copied from music_yama.py: wavetable
# string pads, sine drones, bowed glass, felt pulses, an additive piano). No real songs, melodies or samples; the chord moves
# are generic (D minor world, resolving to D major) and every line is written here. Tone (hard, owner): serious and suspenseful
# with a light ironic edge (the man keeps getting hit), no memes, no comedy stingers.
#   pulse     0-hit7    a low felt heartbeat (D1 / A1) that grows louder and a little quicker with each of the seven hits,
#                       and stops dead after the seventh
#   drone     0-hit7    a very low D1 drone under it that swells a little after each hit
#   strings   0-hit7    soft string pads (Dm9 Bbmaj7 Gm Dm F(add9) ... one chord per shot) whose level steps up after every hit
#   swells    each hit  a held, soft string swell as the dust settles after each of the seven hits, each a little bigger
#   sigh      hits 2-7  a dry, muted two-note sigh (a falling semitone on a hollow low voice) a beat after the hit - the wry edge
#   (silence) hit7+1 s  -> the bear: near-silence (only the world) ...
#   wry       'steal'   ... then one dry low note and a tiny plucked pair as the bear takes the fish: the wry beat
#   piano     storm-end 'They say lightning never strikes the same place twice': a soft piano in D minor (Dm Bb F Gm / Bb), a very soft
#                       string bed under it; on the name unlock (ROY SULLIVAN) it turns to D major (warm resolve), a few high notes over the
#                       photograph, ringing out into the end
#   python tools/audio/music_lightning.py   -> videos/04-lightning/audio/music.wav (before ducking) + part levels
import hashlib
import os
import sys
import numpy as np
from dsp import SR, TAU, ns, tt, rng, dbg, lp, hp, bp, pan, st, place, fades, make_ir, convolve_st, integrated, momentary_max, colored, smooth_noise, shape, phase, write_wav
import beats_lightning

BT = beats_lightning.Beats()
B = BT.B
SEG = BT.SEG
FPS = beats_lightning.FPS
N = ns(BT.DUR)
TOTAL = BT.TOTAL
HERE = os.path.dirname(os.path.abspath(__file__))
AUD = beats_lightning.AUD
END_FADE = 2.4
LEVEL_OFFSET = 9.0          # dB on every part level below (the score sits this much closer to the voice)


def S(f):
    return f / FPS


def m2f(m):
    return 440.0 * 2 ** ((m - 69) / 12.0)


NOTE = {"C": 0, "Db": 1, "D": 2, "Eb": 3, "E": 4, "F": 5, "Gb": 6, "G": 7, "Ab": 8, "A": 9, "Bb": 10, "B": 11}


def nm(s):
    """'D3' -> midi"""
    return 12 * (int(s[-1]) + 1) + NOTE[s[:-1]]


def hz(s):
    return m2f(nm(s))


# ================================================================ voices
_TABLES = {}


def wt_osc(f, weights, r, ph0=None):
    """wavetable oscillator: per-sample frequency f, harmonic weights -> mono"""
    key = tuple(np.round(weights, 5))
    tab = _TABLES.get(key)
    if tab is None:
        x = np.arange(4096) / 4096
        tab = sum(w * np.sin(TAU * (k + 1) * x) for k, w in enumerate(weights))
        tab = np.append(tab, tab[0])
        _TABLES[key] = tab
    ph = np.cumsum(f) / SR + (r.uniform() if ph0 is None else ph0)
    idx = (ph % 1.0) * 4096
    return np.interp(idx, np.arange(4097), tab)


def pad_note(f0, dur, r, att=1.5, rel=2.0, warm=900.0, detune=6.0, voices=3, air=0.0):
    """a soft string-like pad note: detuned band-limited saws through a warm roll-off, stereo"""
    n = ns(dur + rel)
    t = np.arange(n) / SR
    K = max(1, int(min(28, 5000 / f0)))
    w = np.array([(1 / k) / (1 + (k * f0 / warm) ** 2) for k in range(1, K + 1)])
    out = np.zeros((2, n))
    for vi in range(voices):
        dc = (vi - (voices - 1) / 2) * detune * 2 / max(1, voices - 1)
        cents = dc + 2.5 * np.sin(TAU * r.uniform(0.1, 0.3) * t + r.uniform(0, TAU))
        y = wt_osc(f0 * 2 ** (cents / 1200), w, r)
        out += pan(y, (vi - (voices - 1) / 2) * 0.55)
    if air:
        out += air * bp(np.stack([colored(n, r, 0.8), colored(n, r, 0.8)]), f0 * 2, f0 * 8, 1)
    e = np.ones(n)
    a = ns(att)
    e[:a] = (0.5 - 0.5 * np.cos(np.pi * np.arange(a) / a))
    d = ns(dur)
    e[d:] *= np.exp(-np.arange(n - d) / SR / (rel / 4))
    return out * e[None, :] / voices


def chord_pad(notes, dur, r, **kw):
    ys = [pad_note(hz(x) if isinstance(x, str) else x, dur, r, **kw) for x in notes]
    n = max(y.shape[1] for y in ys)
    out = np.zeros((2, n))
    for y in ys:
        out[:, :y.shape[1]] += y
    return out / np.sqrt(len(ys))


def drone(f, dur, r, att=2.0, rel=2.5, beat=0.15):
    """a low sine drone with a faint octave and slow beating"""
    n = ns(dur + rel)
    t = np.arange(n) / SR
    y = np.sin(TAU * f * t) + 0.5 * np.sin(TAU * (f + beat) * t + 1.0) + 0.25 * np.sin(TAU * 2 * f * t + 0.3) + 0.06 * np.sin(TAU * 3 * f * t)
    e = np.clip(t / att, 0, 1) ** 2 * np.clip((dur + rel - t) / rel, 0, 1) ** 1.5
    return st(y * e)


def glass(freqs, dur, r, att=2.5, rel=1.5):
    """bowed-glass shimmer: pure partials with slow independent tremolos (stereo)"""
    n = ns(dur + rel)
    t = np.arange(n) / SR
    out = np.zeros((2, n))
    for f in freqs:
        tr = 0.65 + 0.35 * np.sin(TAU * r.uniform(0.15, 0.5) * t + r.uniform(0, TAU))
        y = (np.sin(TAU * f * t) + 0.15 * np.sin(TAU * 2.01 * f * t)) * tr
        out += pan(y, r.uniform(-0.6, 0.6))
    e = np.clip(t / att, 0, 1) ** 2 * np.clip((dur + rel - t) / rel, 0, 1)
    return out * e[None, :] / np.sqrt(len(freqs))


def hollow(f, dur, r, att=0.25, tau=1.6):
    """a hollow low note (odd partials, breathy): the empty seat"""
    n = ns(dur)
    t = np.arange(n) / SR
    y = np.sin(TAU * f * t) + 0.33 * np.sin(TAU * 3 * f * t + 0.4) + 0.12 * np.sin(TAU * 5 * f * t + 1.1) + 0.05 * np.sin(TAU * 7 * f * t)
    y = y * (1 + 0.04 * np.sin(TAU * 4.5 * t))
    br = bp(colored(n, r, 0.5), f * 2.5, f * 7, 1) * 0.15
    e = np.clip(t / att, 0, 1) ** 1.5 * np.exp(-np.maximum(t - att, 0) / tau)
    return fades(st((y + br) * e), 0.002, 0.4)


def felt(f, r, vel=0.5, dur=1.6):
    """a felt-muted low piano / harp-like pulse note"""
    t = tt(dur)
    y = sum((1 / k ** 1.6) * np.exp(-t / (0.5 / k)) * np.sin(TAU * k * f * t + r.uniform(0, TAU)) for k in range(1, 7))
    y += lp(r.standard_normal(len(t)), 400, 2) * np.exp(-t / 0.01) * 0.25
    return fades(lp(y, 1200, 1) * vel * np.clip(t / 0.006, 0, 1), 0.0005, 0.3)


def piano(f, dur, r, vel=0.45, rel=0.35):
    """additive piano: stiff-string partials (inharmonic), hammer-position comb, two-stage decay, 2-3 detuned strings,
    hammer knock; `dur` = until the damper (then `rel` release). Mono."""
    n = ns(dur + rel + 0.05)
    t = np.arange(n) / SR
    Bc = 0.00012 * (f / 261.6) ** 0.9 + 0.00003
    K = int(min(26, 6500 / f))
    y = np.zeros(n)
    bright = 0.42 - 0.3 * vel
    nstr = 1 if f < 90 else (2 if f < 260 else 3)
    for k in range(1, K + 1):
        fk = k * f * np.sqrt(1 + Bc * k * k)
        if fk > SR * 0.42:
            break
        ak = (1 / k ** 0.9) * abs(np.sin(np.pi * k / 7.3)) * np.exp(-k * bright)
        t1 = 0.55 * (261.6 / f) ** 0.55 / (1 + 0.09 * k)
        t2 = 4.5 * (261.6 / f) ** 0.6 / (1 + 0.06 * k)
        env = 0.72 * np.exp(-t / t1) + 0.28 * np.exp(-t / t2)
        for s in range(nstr):
            dt = (s - (nstr - 1) / 2) * r.uniform(0.15, 0.35)
            y += ak / nstr * env * np.sin(TAU * fk * 2 ** (dt / 1200) * t + r.uniform(0, TAU))
    knock = lp(r.standard_normal(n), 1200 + 3000 * vel, 2) * np.exp(-t / 0.004) * 0.12 + np.sin(TAU * 90 * t) * np.exp(-t / 0.02) * 0.05
    y = (y + knock) * np.clip(t / 0.002, 0, 1)
    d = ns(dur)
    if d < n:
        y[d:] *= np.exp(-np.arange(n - d) / SR / (rel / 5))
    return fades(y * vel, 0.0005, 0.02)


# ================================================================ part container
class Part:
    """a stereo buffer for frames [f0, f1) (+ tail s); level = LU vs the voice; mode 'int' (integrated) or 'mom' (max momentary)"""

    def __init__(self, name, f0, f1, level, mode="int", tail=0.0, desc="", verb=0.3):
        self.name, self.f0, self.f1, self.level, self.mode, self.desc, self.verb = name, f0, f1, level, mode, desc, verb
        self.t0 = S(f0)
        self.x = np.zeros((2, ns(S(f1 - f0) + tail)))

    def put(self, sig, frame, gain=1.0, p=0.0, sec=False):
        sig = np.asarray(sig, float)
        sig = pan(sig, p) if sig.ndim == 1 else sig
        t = frame if sec else S(frame)
        place(self.x, sig, t - self.t0, gain)

    def gain_curve(self, pts):
        """pts = [(frame, gain)] piecewise linear"""
        t = self.t0 + np.arange(self.x.shape[1]) / SR
        self.x *= np.interp(t, [S(p[0]) for p in pts], [p[1] for p in pts])[None, :]


def chords_into(P, seq, end, r, gain=1.0, x=0.6, **kw):
    """seq = [(frame, [notes])]: each chord fades in over 2x s centred on its change and holds x s past the next one,
    so neighbours cross-fade without a dip"""
    kw.pop("att", None)
    for i, (f, notes) in enumerate(seq):
        f1 = seq[i + 1][0] if i + 1 < len(seq) else end
        P.put(chord_pad(notes, S(f1 - f) + 2 * x, r, att=2 * x, **kw), f - x * FPS, gain)


# ================================================================ the parts
from sfx_lightning import TT as TM, HITS  # noqa: E402  (the shared timeline of the sound)

D2D = "D"


def at_word(a, default):
    try:
        return BT.at(a)
    except (KeyError, ValueError):
        return int(default)


def hit_steps(base, inc, start=0, end=None, ramp=14, first=0):
    """gain keys [(frame, gain)]: `base` until the first hit, +inc after each of the seven hits (a ramp of `ramp` frames each)"""
    end = TOTAL if end is None else end
    pts = [(start, base)]
    g = base
    for k, h in enumerate(HITS):
        if k < first:
            continue
        pts.append((h - 1, g))
        g += inc
        pts.append((h + ramp, g))
    pts.append((end, g))
    return pts


def pulse():
    """a low felt heartbeat that grows (louder, a little quicker) with each hit and stops dead after the seventh"""
    r = rng(1)
    h7 = TM["hit7"]
    P = Part("pulse", 0, h7 + 16, -31, desc="a low felt heartbeat (D1 + D2, A1) under the story: louder and a little quicker after each of the seven hits; stops dead after the seventh")
    tm = 0.4
    end_s = S(h7 + 12)
    while tm < end_s:
        f = tm * FPS
        k = sum(1 for h in HITS if f >= h)
        vel = 0.34 + 0.06 * k
        period = 1.3 - 0.075 * k
        a_, b_ = felt(hz("D1"), r, vel, 1.4), 0.55 * felt(hz("D2"), r, vel * 0.8, 1.1)
        y = np.zeros(max(len(a_), len(b_)))
        y[:len(a_)] += a_
        y[:len(b_)] += b_
        P.put(y, tm, 1.0, sec=True)
        P.put(felt(hz("A1"), r, vel * 0.62, 1.0), tm + 0.27 + 0.0 * k, 1.0, sec=True)
        tm += period
    P.gain_curve(hit_steps(0.55, 0.12, 0, h7 + 16) + [(h7 + 16, 0.0)])
    return [P]


def drone_part():
    r = rng(2)
    h7, st_ = TM["hit7"], TM["steal"]
    P = Part("drone", 0, st_ + 24, -35, desc="a very low D1 drone with a far glass fifth: swells a little after each hit, hushes to almost nothing over the bear")
    P.put(drone(hz("D1"), S(st_ + 24), r, att=1.0, rel=1.0, beat=0.12), 0, 1.0, sec=True)
    P.put(glass([hz("A4"), hz("D5")], S(h7 - 30), r, att=3.0, rel=2.0), 3.0, 0.2, sec=True)
    keys = hit_steps(0.45, 0.1, 0, h7 + 12)
    keys += [(h7 + 30, 0.12), (TM["steal"] - 6, 0.1), (TM["steal"] + 24, 0.0)]
    P.gain_curve(keys)
    return [P]


def strings():
    r = rng(3)
    S_ = SEG
    h7 = TM["hit7"]
    seq = [(0, ["D2", "A2", "E3", "F3"]), (S_["oneMan"], ["D2", "A2", "F3", "A3"]), (S_["tower"], ["Bb1", "F2", "A2", "D3"]), (S_["towerHit"], ["G1", "D2", "Bb2", "G3"]),
           (S_["ground"], ["D2", "A2", "D3", "F3"]), (S_["road"], ["F2", "C3", "G3", "A3"]), (S_["cab"], ["G1", "F2", "Bb2", "D3"]), (S_["cliff"], ["D2", "A2", "E3", "G3"]),
           (S_["yard"], ["F2", "C3", "F3", "A3"]), (S_["office"], ["G1", "D2", "G2", "Bb2"]), (S_["can"], ["Bb1", "F2", "Bb2", "D3"]), (S_["chase"], ["D2", "A2", "D3", "F3"]),
           (S_["out"], ["Eb2", "Bb2", "D3", "G3"]), (S_["pour"], ["F2", "C3", "F3", "A3"]), (S_["coworkers"], ["D2", "A2", "E3", "F3"]), (TM["flash7"] - 40, ["Bb1", "F2", "D3", "F3"]),
           (S_["trail"], ["G1", "D2", "Bb2", "D3"]), (S_["pond"], ["D2", "A2", "D3", "F3"])]
    P = Part("strings", 0, h7 + 40, -33, tail=2.0, desc="soft string pads, one chord per shot (Dm9, Dm/F, Bbmaj7, Gm, Dm, F(add9), Gm7, Dsus, F, Gm, Bb, Dm, Ebmaj7, F, Dm, Bb, Gm, Dm); "
                                                          "the level steps up after every hit; gone after the seventh")
    chords_into(P, seq, h7 + 30, r, att=2.4, rel=1.2, warm=820)
    keys = hit_steps(0.55, 0.11, 0, h7 + 40, 18)
    keys += [(S_["yard"], 0.62), (TM["yard"] - 20, 0.62), (TM["yard"] + 8, 1.0)]       # the sunny yard before the strike is lighter
    keys = sorted(set(keys))
    # the sunny yard dip multiplies the stepped curve, so build it as two curves
    t = np.arange(P.x.shape[1]) / SR + P.t0
    base = np.interp(t, [S(p[0]) for p in sorted(hit_steps(0.55, 0.11, 0, h7 + 40, 18))], [p[1] for p in sorted(hit_steps(0.55, 0.11, 0, h7 + 40, 18))])
    sun = np.interp(t, [S(S_["yard"] - 10), S(S_["yard"]), S(TM["yard"] - 20), S(TM["yard"] + 8)], [1.0, 0.62, 0.62, 1.0])
    can_sun = np.interp(t, [S(S_["can"] - 10), S(S_["can"]), S(S_["chase"] - 6), S(S_["chase"] + 14)], [1.0, 0.7, 0.7, 1.0])
    fade = np.interp(t, [S(h7 + 4), S(h7 + 40)], [1.0, 0.0])
    P.x *= (base * sun * can_sun * fade)[None, :]
    return [P]


def swells():
    out = []
    notes_a = ["D2", "A2", "D3", "F3", "A3"]
    notes_b = ["D2", "A2", "D3", "F3", "A3", "D4"]
    notes_c = ["Bb1", "F2", "Bb2", "D3", "F3", "A3"]
    for k, h in enumerate(HITS):
        r = rng(40 + k)
        P = Part(f"swell{k + 1}", h - 2, h + 130, -34 + 1.3 * k, mode="mom", desc=f"after hit {k + 1}: a held soft string swell as the dust settles (a little bigger each time)")
        P.put(chord_pad(notes_b if k >= 3 else (notes_c if k == 2 else notes_a), 3.2 + 0.2 * k, r, att=0.35, rel=2.2, warm=900 + 80 * k, voices=3 + (k >= 3)), h + 2, 1.0)
        out.append(P)
    return out


def sighs():
    out = []
    for k, h in enumerate(HITS[:-1]):
        if k == 0:
            continue
        r = rng(60 + k)
        P = Part(f"sigh{k + 1}", h + 16, h + 90, -33 + 0.6 * k, mode="mom", desc=f"after hit {k + 1}: a dry, muted two-note sigh (falling semitone, hollow low voice) - the wry edge")
        P.put(hollow(hz("F3"), 0.7, r, att=0.06, tau=0.35), h + 26, 1.0, p=-0.2)
        P.put(hollow(hz("E3"), 0.9, r, att=0.08, tau=0.45), h + 26 + 12, 0.85, p=-0.1)
        out.append(P)
    return out


def wry():
    r = rng(70)
    st_ = TM["steal"]
    P = Part("wry", st_ - 4, st_ + 80, -29, mode="mom", desc="the bear takes the fish: one dry low note + a tiny plucked pair (falling minor third) - the wry beat")
    P.put(hollow(hz("D2"), 1.1, r, att=0.04, tau=0.4), st_ - 1, 1.0)
    P.put(felt(hz("A4"), r, 0.5, 0.9), st_ + 11, 0.9, p=0.2)
    P.put(felt(hz("F4"), r, 0.55, 1.0), st_ + 19, 0.9, p=0.2)
    return [P]


def piano_score():
    t = TM
    S_ = SEG
    never = at_word("never", S_["storm"] + 20)
    twice = at_word("twice", never + 40)
    finding = at_word("seven#3", S_["hats"] + 22)
    sc = [
        (S_["storm"], ["D2", "A2"], ["F3", "A3", "D4"]),
        (never, ["Bb1", "F2"], ["D3", "F3", "Bb3"]),
        (twice - 10, ["F1", "C2"], ["A2", "C3", "F3"]),
        (S_["hats"], ["G1", "D2"], ["Bb2", "D3", "G3"]),
        (finding - 8, ["Bb1", "F2"], ["D3", "F3", "A3"]),
        (S_["name"] - 4, ["A1", "E2"], ["G3", "Db4", "E4"]),
        (t["rv_lock_r0"], ["D1", "A1", "D2"], ["Gb3", "A3", "D4", "E4"]),
        (t["rv_click"], ["D1", "A1", "D2"], ["A3", "D4", "Gb4", "E5"]),
        (t["rv_card0"] + 16, ["G1", "D2"], ["B3", "D4", "G4"]),
        (t["rv_sweep0"] - 4, ["D1", "A1", "D2"], ["A3", "D4", "Gb4", "A4"]),
    ]
    mel = [(S_["storm"] + 12, "D5"), (never + 4, "A4"), (twice - 6, "C5"), (S_["hats"] + 8, "Bb4"), (finding - 4, "A4"), (S_["name"] + 4, "E5"),
           (t["rv_lock_r0"] + 4, "Gb5"), (t["rv_click"] + 2, "A5"), (t["rv_card0"] + 6, "D6"), (t["rv_card0"] + 30, "Gb5"), (t["rv_sweep0"], "E5"), (t["rv_sweep0"] + 36, "D5")]
    return sc, mel


def piano_part():
    r = rng(7)
    sc, mel = piano_score()
    a = sc[0][0] - 2
    t = TM
    P = Part("piano", a, TOTAL, -21, tail=0.0, desc="'They say lightning never strikes the same place twice': a soft original piano in D minor (Dm Bb F Gm Bb), turning to D major on the name unlock "
                                                    "(A7 -> D), high notes over the photograph, ringing out to the end", verb=0.42)
    for i, (f, bass, ch) in enumerate(sc):
        f1 = sc[i + 1][0] if i + 1 < len(sc) else TOTAL + 60
        hold = S(f1 - f) + 0.08
        last = f >= t["rv_lock_r0"]
        for j, x in enumerate(bass):
            P.put(piano(hz(x), hold, r, 0.38 if not last else 0.46), f + (j * 1.2 if last else 0), p=-0.35)
        for j, x in enumerate(ch):
            roll = (j + 1) * (2.2 if last else 1.6)
            P.put(piano(hz(x), hold, r, 0.26 + 0.02 * j + (0.03 if last else 0)), f + roll, p=-0.1 + 0.12 * j)
    for i, (f, x) in enumerate(mel):
        f1 = mel[i + 1][0] if i + 1 < len(mel) else TOTAL + 60
        P.put(piano(hz(x), max(0.3, S(f1 - f) + 0.15), r, 0.38 if nm(x) < 77 else 0.3), f, p=0.25)
    P.gain_curve([(a, 0.7), (SEG["hats"], 1.0), (t["rv_lock_r0"] - 8, 1.0), (t["rv_click"], 1.25), (TOTAL, 1.3)])
    U = Part("piano_bed", SEG["storm"] + 10, TOTAL, -32, desc="a very soft string bed under the piano (Dm Bb F Gm Bb, A -> D major)")
    seq = [(s[0], [n for n in s[2]]) for s in sc]
    seq = [(f, [x[:-1] + str(int(x[-1]) + 1) for x in notes]) for f, notes in seq]
    chords_into(U, seq, TOTAL + 30, r, att=2.0, rel=1.5, warm=1000)
    U.gain_curve([(SEG["storm"] + 10, 0.0), (SEG["hats"], 0.8), (t["rv_lock_r0"], 1.0), (TOTAL, 0.85)])
    R = Part("resolve", t["rv_lock_r0"] - 8, TOTAL, -29, desc="the warm resolve on the name unlock: a D-major pad (D A D F# A) blooming over ROY SULLIVAN and holding under the photograph")
    R.put(chord_pad(["D2", "A2", "D3", "Gb3", "A3"], S(TOTAL - t["rv_lock_r0"]) + 1.0, r, att=3.0, rel=2.4, warm=1100, air=0.02), t["rv_lock_r0"] - 8, 1.0)
    R.gain_curve([(t["rv_lock_r0"] - 8, 0.0), (t["rv_lock_r0"] + 20, 0.6), (t["rv_click"] + 4, 1.0), (TOTAL, 0.85)])
    return [P, U, R]


PARTS = [pulse, drone_part, strings, swells, sighs, wry, piano_part]


def source_hash():
    h = hashlib.sha1()
    for f in ("music_lightning.py", "sfx_lightning.py", "dsp.py", "beats_lightning.py"):
        h.update(open(os.path.join(HERE, f), "rb").read())
    h.update(open(beats_lightning.CACHE, "rb").read())
    return h.hexdigest()[:12]


def render(v_ref, log=print):
    """all parts, each levelled to its LU vs the voice (integrated, or max momentary for swells), one shared hall reverb -> (stereo, parts)"""
    dry = np.zeros((2, N))
    send = np.zeros((2, N))
    parts = []
    for fn in PARTS:
        for p in fn():
            cur = integrated(p.x) if p.mode == "int" else momentary_max(p.x)
            g = v_ref + p.level + LEVEL_OFFSET - cur if np.isfinite(cur) else 0.0
            p.gain = g
            place(dry, p.x * dbg(g), p.t0)
            place(send, p.x * dbg(g) * p.verb, p.t0)
            parts.append(p)
        log(f"music: {fn.__name__} done")
    wet = convolve_st(send, make_ir(rt60=3.0, seed=77, pre=0.025, hf=1.25, early=[(0.031, 0.3, -0.5), (0.057, 0.25, 0.5), (0.089, 0.2, 0.0)]))
    out = hp(dry + 0.55 * wet, 30, 2)
    tail = np.ones(N)
    k0 = N - ns(END_FADE)
    tail[k0:] = (0.5 + 0.5 * np.cos(np.pi * np.arange(N - k0) / (N - k0))) ** 1.5
    return fades(out * tail[None, :], 0.003, 0.003), parts


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:  # noqa
        pass
    import mix_lightning
    v = st(mix_lightning.voice_for_mix())
    m, parts = render(integrated(v), print)
    os.makedirs(AUD, exist_ok=True)
    write_wav(os.path.join(AUD, "music.wav"), m)
    for p in parts:
        print(f"{p.name:<16} {p.f0:5d}-{p.f1:<5d} {p.level:+5.0f} LU ({p.mode})  {p.desc}")
    print(f"wrote {os.path.join(AUD, 'music.wav')} (before ducking)")


if __name__ == "__main__":
    main()
