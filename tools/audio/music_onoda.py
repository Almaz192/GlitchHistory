# Video 01 "Onoda" music: ALL ORIGINAL, synthesized here (own wavetable pads, sub drones, a bowed-glass tension
# cluster, hollow low notes, felt pulses and an additive piano). No real songs, melodies or samples; the chord moves
# are generic (D minor -> its relative F major), every line is written here. Parts are timed to the edit
# (beats_onoda.py) and levelled against the voice; mix_onoda.py ducks them under the voice. Part container and
# render follow <ROOT>/Generations/tools/audio/music02.py.
#   glide      0-100     airy open fifth over the high glide
#   eyes       90-178    low tense swell holding on the old man's eyes (D drone + Eb cluster + glass shimmer)
#   beach      176-548   1944: low Dm pad; Bb on 'never', Gm7 on 'promise'; a warm F-major swell on the hand on the
#                        shoulder; C-sus into the lantern flame
#   years      541-1320  the years: slow chords (Dm Bb Gm A Dm Bb Gm Eb Dm A), a soft felt pulse while the counter runs,
#                        two hollow low notes on the empty seats, a heavy still drone at dusk over the empty path
#   traveler   1316-1590 first warmth (F, C/E, Dm7, Bb, Gm), a low pulse on 'only my commander', unresolved A-sus
#   last order 1582-1880 dark Dm, a warm Bb(add9) swell on the old man, F/A on the salute, Gm, A-sus -> fades under
#   piano      1764-2214 'stop fighting': a soft piano in F (F C/E Dm Bb F/A Gm7 Csus-C ... F(add9) on the name lock),
#                        a few high notes over the photo card, ringing out into the end (no abrupt cut)
#   python tools/audio/music_onoda.py   -> videos/01-onoda/audio/music.wav (before ducking) + part levels
import hashlib
import os
import sys
import numpy as np
from dsp import SR, TAU, ns, tt, rng, dbg, lp, hp, bp, pan, st, place, fades, make_ir, convolve_st, integrated, momentary_max, colored, \
    smooth_noise, shape, phase, write_wav
import beats_onoda

BT = beats_onoda.Beats()
B = BT.B
FPS = beats_onoda.FPS
N = ns(BT.DUR)
TOTAL = BT.TOTAL
HERE = os.path.dirname(os.path.abspath(__file__))
AUD = beats_onoda.AUD
END_FADE = 1.5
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
def glide():
    r = rng(1)
    P = Part("glide", 0, 110, -27, desc="airy open fifth (D A E) under the high glide; thins into the canopy")
    P.put(chord_pad(["D3", "A3", "E4"], S(100), r, att=0.25, rel=1.2, warm=1400, air=0.15), 0)
    P.put(glass([hz("A5"), hz("E6")], S(90), r, att=0.5, rel=1.0), 0, 0.25)
    P.gain_curve([(0, 1.0), (50, 1.0), (70, 0.55), (110, 0.4)])
    return [P]


def eyes():
    r = rng(2)
    P = Part("eyes", 84, 182, -21, desc="low tense swell holding on his eyes: D drone, D/Eb cluster, glass shimmer rising into the pupil")
    d = S(B["s12_cut"] - 84)
    P.put(drone(hz("D2"), d, r, att=1.2, rel=0.2), 84)
    P.put(chord_pad(["D3", "Eb3", "A3"], d, r, att=1.6, rel=0.2, warm=700), 84, 0.9)
    P.put(glass([hz("D6"), hz("Eb6"), hz("A6")], d, r, att=2.0, rel=0.2), 84, 0.35)
    P.gain_curve([(84, 0.0), (B["s12_land"], 0.5), (B["s12_eyes"] + 10, 0.8), (B["s12_push"], 0.9), (B["s12_cut"] - 4, 1.0), (B["s12_cut"], 0.0), (182, 0.0)])
    return [P]


def beach():
    r = rng(3)
    c0, end = B["s12_cut"] + 8, B["seg_years"]
    P = Part("beach", c0, end + 8, -27, desc="1944 night beach: low pad Dm -> Bb ('never') -> Gm7 ('promise') -> F (hand) -> Csus4/C into the flame")
    seq = [(c0, ["D2", "A2", "D3", "F3"]), (B["s12_order"], ["D2", "A2", "F3", "A3"]), (B["s12_never"], ["Bb1", "F2", "D3", "F3"]),
           (B["s12_promise"], ["G1", "D2", "Bb2", "F3"]), (B["s12_hand"], ["F1", "C2", "A2", "F3"]), (B["s12_lantern"], ["C2", "G2", "F3", "C4"]),
           (B["s12_lantern"] + 18, ["C2", "G2", "E3", "C4"])]
    chords_into(P, seq, end + 6, r, att=2.2, rel=1.0, warm=800)
    P.gain_curve([(c0, 0.35), (c0 + 40, 0.8), (B["s12_reveal"], 1.0), (end - 6, 1.0), (end + 8, 0.0)])
    W = Part("warm_swell", B["s12_hand"] - 14, end + 8, -18, mode="mom", desc="warm F-major swell on the hand on the shoulder (a high octave opens)")
    W.put(chord_pad(["F3", "A3", "C4", "F4", "A4"], S(end - B["s12_hand"]) + 0.2, r, att=1.0, rel=0.8, warm=1600, detune=8), B["s12_hand"] - 14)
    W.put(glass([hz("C6"), hz("F6")], S(end - B["s12_hand"]), r, att=1.0, rel=0.5), B["s12_hand"] - 10, 0.25)
    W.gain_curve([(B["s12_hand"] - 14, 0.0), (B["s12_hand"] + 18, 1.0), (B["s12_come"], 0.7), (end - 4, 0.55), (end + 6, 0.0)])
    return [P, W]


def years():
    r = rng(4)
    a, end = B["seg_years"], B["seg_traveler"]
    P = Part("years", a - 30, end + 10, -26, desc="the years: slow chords Dm Bb Gm A Dm Bb Gm Eb(Japan declared him dead) Dm A, swelling and thinning with the story")
    seq = [(a, ["D2", "A2", "D3", "F3"]), (B["s34_papers"], ["Bb1", "F2", "D3", "F3"]), (B["s34_wind"], ["G1", "D2", "Bb2", "D3"]),
           (B["s34_father"], ["A1", "E2", "D3", "E3"]), (B["s34_calls"], ["A1", "E2", "C#3".replace("C#", "Db"), "E3"]), (B["s34_away"], ["D2", "A2", "D3", "F3"]),
           (B["s34_search"], ["Bb1", "F2", "D3", "F3"]), (B["s34_shot"], ["G1", "D2", "Bb2", "D3"]), (B["s34_japan"], ["Eb2", "Bb2", "Eb3", "G3"]),
           (B["s34_around"], ["D2", "A2", "D3", "F3"]), (B["s34_believed"], ["A1", "E2", "D3", "E3"])]
    chords_into(P, seq, end + 8, r, att=2.6, rel=1.2, warm=750)
    P.gain_curve([(a - 30, 0.0), (a, 0.65), (a + 20, 0.8), (B["s34_father"], 1.0), (B["s34_search"], 0.9), (B["vanish_bc"] - 10, 0.55), (B["s34_shot"], 0.8), (B["s34_dead"], 0.9),
                  (B["s34_around"], 0.6), (end, 0.7), (end + 10, 0.0)])
    # felt pulse while the counter runs (72 BPM = 25 frames; roots follow the chords)
    Q = Part("pulse", B["ov_over"], B["s34_trick2"] + 60, -30, desc="a soft felt pulse (72 BPM) while the counter starts running, fading out before the rain")
    roots = [(B["ov_over"], "D2"), (B["s34_papers"], "Bb1"), (B["s34_wind"], "G1"), (B["s34_father"], "A1"), (B["s34_away"], "D2")]
    f = B["ov_over"]
    k = 0
    while f < B["s34_trick2"] + 30:
        root = [x for x in roots if x[0] <= f][-1][1]
        note = hz(root) * (1.5 if k % 2 else 1.0)
        Q.put(felt(note, r, 0.55 if k % 2 == 0 else 0.35), f, p=-0.15 if k % 2 else 0.15)
        f += 25
        k += 1
    Q.gain_curve([(B["ov_over"], 0.6), (B["ov_over"] + 50, 1.0), (B["s34_search"] - 20, 0.8), (B["s34_trick2"] + 40, 0.0)])
    # the empty seats: two hollow low notes (A2 then F2)
    fb = B["vanish_bc"]
    H = Part("hollow", B["reveal_a"] - 2, fb + 140, -17, mode="mom",
             desc=f"the empty seats: a faint hollow note as his first man's log comes round empty ({B['reveal_a']}); on 'were shot' the pale flash ({fb}) "
                  f"and the two empty logs - two hollow low notes (A2, F2)")
    H.put(hollow(hz("D3"), 2.6, r, tau=1.2), B["reveal_a"], 0.35, p=0.2)
    H.put(hollow(hz("A2"), 3.2, r), fb, 1.0, p=-0.15)
    H.put(hollow(hz("F2"), 3.6, r, tau=2.0), fb + 13, 0.95, p=0.15)
    # dusk over the empty path: heavy still drone (D + Bb), no movement
    D = Part("dusk_drone", B["s34_around"] - 6, B["s34_believed"] + 30, -24, desc="dusk at the empty village path: a heavy, still low drone (D1/D2 + a far Bb)")
    dd = S(B["s34_believed"] + 20 - B["s34_around"])
    D.put(drone(hz("D2"), dd, r, att=1.5, rel=1.0, beat=0.12), B["s34_around"] - 6)
    D.put(drone(hz("D1"), dd, r, att=2.0, rel=1.0, beat=0.08), B["s34_around"] - 6, 0.6)
    D.put(glass([hz("Bb4"), hz("D5")], dd, r, att=2.0, rel=1.0), B["s34_around"] + 10, 0.18)
    return [P, Q, H, D]


def traveler():
    r = rng(5)
    a, end = B["seg_traveler"], B["seg_lastOrder"]
    P = Part("traveler", a - 30, end + 12, -26, desc="1974: first warmth (F, C/E, Dm7, Bb), Gm under 'only my commander', unresolved A-sus on 'in person'")
    seq = [(a, ["F2", "C3", "F3", "A3"]), (B["s34_found"], ["E2", "C3", "G3", "C4"]), (B["s34_simply"], ["D2", "A2", "F3", "C4"]),
           (B["s34_gave"], ["Bb1", "F2", "D3", "F3"]), (B["s34_only"], ["G1", "D2", "Bb2", "D3"]), (B["s34_inP"], ["A1", "E2", "D3", "E3"])]
    chords_into(P, seq, end + 10, r, att=2.2, rel=1.2, warm=850)
    P.gain_curve([(a - 30, 0.0), (a, 0.65), (a + 30, 0.9), (B["s34_gave"], 1.0), (end, 0.9), (end + 12, 0.0)])
    L = Part("answer_pulse", B["s34_only"] - 2, B["s34_only"] + 80, -21, mode="mom", desc="a low felt pulse on 'only my commander' (the head shake)")
    L.put(felt(hz("G1"), r, 0.9, 2.2), B["s34_only"])
    L.put(drone(hz("G1"), 1.8, r, att=0.05, rel=1.0), B["s34_only"], 0.25)
    return [P, L]


def last_order():
    r = rng(6)
    a = B["seg_lastOrder"]
    pe = B["s5_stop"]
    P = Part("last_order", a - 30, pe + 140, -26, desc="the last order: dark Dm, Bb(add9) swell on the old man, F/A on the salute, Gm, A-sus; fades under the piano")
    seq = [(a, ["D2", "A2", "D3", "F3"]), (B["s5_oldMan"], ["Bb1", "F2", "C3", "D3", "F3"]), (B["s5_flew"], ["A1", "F2", "C3", "F3"]),
           (B["s5_give"], ["G1", "D2", "Bb2", "D3"]), (B["s5_order"], ["A1", "E2", "D3", "E3"]), (pe, ["F1", "C2", "A2", "F3"])]
    chords_into(P, seq, pe + 130, r, att=2.4, rel=1.5, warm=800)
    P.gain_curve([(a - 30, 0.0), (a, 0.55), (a + 30, 0.7), (B["s5_oldMan"] + 10, 1.0), (pe, 1.0), (pe + 40, 0.45), (pe + 130, 0.0)])
    W = Part("recognition", B["s5_oldMan"] - 10, B["s5_flew"] + 30, -20, mode="mom", desc="a warm swell as the old commander is revealed")
    W.put(chord_pad(["F3", "Bb3", "C4", "D4", "F4"], S(B["s5_flew"] - B["s5_oldMan"]) + 0.5, r, att=0.9, rel=0.9, warm=1500), B["s5_oldMan"] - 10)
    W.gain_curve([(B["s5_oldMan"] - 10, 0.0), (B["s5_books"], 1.0), (B["s5_flew"] + 30, 0.0)])
    return [P, W]


# the piano: (frame, bass notes, chord notes, melody notes [(frame, note)]) - all original
def piano_score():
    b = B
    sc = [
        (b["s5_stop"], ["F2", "C3"], ["A3", "C4", "F4"]),
        (b["s5_soldier"], ["E2", "C3"], ["G3", "C4", "E4"]),
        (b["days_freeze"], ["D2", "A2"], ["F3", "A3", "D4"]),
        (b["s5_one"], ["Bb1", "F2"], ["D3", "F3", "Bb3"]),
        (b["s5_one"] + 46, ["A1", "F2"], ["C3", "F3", "A3"]),
        (b["s5_years"] + 29, ["G1", "D2"], ["Bb2", "F3", "A3"]),
        (b["s5_home"] - 24, ["C2", "G2"], ["F3", "G3", "C4"]),
        (b["s5_home"] - 7, ["C2", "G2"], ["E3", "G3", "C4"]),
        (b["rv_CLICK"], ["F1", "F2", "C3"], ["G3", "A3", "C4", "F4"]),
    ]
    mel = [(b["s5_stop"], "C5"), (b["s5_fighting"] + 2, "A4"), (b["s5_soldier"], "G4"), (b["s5_laid"] + 4, "E4"),
           (b["days_freeze"], "F4"), (b["s5_one"], "D5"), (b["s5_one"] + 26, "C5"), (b["s5_one"] + 46, "A4"), (b["s5_years"], "C5"),
           (b["s5_years"] + 29, "Bb4"), (b["s5_years"] + 55, "A4"), (b["s5_home"] - 24, "G4"), (b["s5_home"] - 7, "E4"), (b["s5_home"] + 8, "G4"),
           (b["rv_CLICK"], "A4"), (b["rv_CLICK"] + 1, "F5"), (b["rv_CARD1"] - 4, "C6"), (b["rv_CARD1"] + 8, "A5"), (b["rv_CARD1"] + 20, "F5")]
    return sc, mel


def piano_part():
    r = rng(7)
    sc, mel = piano_score()
    a = sc[0][0] - 2
    P = Part("piano", a, TOTAL, -19, tail=0.0, desc="'stop fighting': soft original piano in F (F C/E Dm Bb F/A Gm7 Csus-C ... F(add9) on the name lock), "
                                                  "high notes over the photo card, ringing out to the end", verb=0.42)
    for i, (f, bass, ch) in enumerate(sc):
        f1 = sc[i + 1][0] if i + 1 < len(sc) else TOTAL + 60
        hold = S(f1 - f) + 0.08
        last = i == len(sc) - 1
        for j, x in enumerate(bass):
            P.put(piano(hz(x), hold, r, 0.42 if not last else 0.5), f + (j * 1.2 if last else 0), p=-0.35)
        for j, x in enumerate(ch):
            roll = (j + 1) * (2.2 if last else 1.6)
            P.put(piano(hz(x), hold, r, 0.3 + 0.02 * j), f + roll, p=-0.1 + 0.12 * j)
    for i, (f, x) in enumerate(mel):
        f1 = mel[i + 1][0] if i + 1 < len(mel) else TOTAL + 60
        P.put(piano(hz(x), max(0.3, S(f1 - f) + 0.15), r, 0.4 if nm(x) < 77 else 0.34), f, p=0.25)
    P.gain_curve([(a, 0.75), (B["s5_soldier"], 1.0), (B["voice_end"], 1.0), (B["voice_end"] + 24, 1.35), (TOTAL, 1.35)])
    U = Part("piano_bed", B["days_freeze"] - 6, TOTAL, -31, desc="a very soft string bed under the piano (Dm Bb F Gm C F)")
    seq = [(B["days_freeze"], ["D3", "F3", "A3"]), (B["s5_one"], ["D3", "F3", "Bb3"]), (B["s5_one"] + 46, ["C3", "F3", "A3"]),
           (B["s5_years"] + 29, ["D3", "G3", "Bb3"]), (B["s5_home"] - 24, ["C3", "F3", "G3"]), (B["s5_home"] - 7, ["C3", "E3", "G3"]), (B["rv_CLICK"], ["F2", "C3", "F3", "A3", "C4"])]
    chords_into(U, seq, TOTAL + 30, r, att=2.0, rel=1.5, warm=1000)
    U.gain_curve([(B["days_freeze"] - 6, 0.0), (B["s5_one"], 0.8), (B["rv_CLICK"], 1.0), (TOTAL, 0.8)])
    return [P, U]


PARTS = [glide, eyes, beach, years, traveler, last_order, piano_part]


def source_hash():
    h = hashlib.sha1()
    for f in ("music_onoda.py", "dsp.py", "beats_onoda.py"):
        h.update(open(os.path.join(HERE, f), "rb").read())
    h.update(open(beats_onoda.CACHE, "rb").read())
    return h.hexdigest()[:12]


def render(v_ref, log=print):
    """all parts, each levelled to its LU vs the voice (integrated, or max momentary for swells / hits), one shared
    hall reverb -> (stereo, parts)"""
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
    wet = convolve_st(send, make_ir(rt60=3.2, seed=77, pre=0.025, hf=1.25, early=[(0.031, 0.3, -0.5), (0.057, 0.25, 0.5), (0.089, 0.2, 0.0)]))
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
    import mix_onoda
    v = st(mix_onoda.voice_for_mix())
    m, parts = render(integrated(v), print)
    os.makedirs(AUD, exist_ok=True)
    write_wav(os.path.join(AUD, "music.wav"), m)
    for p in parts:
        print(f"{p.name:<16} {p.f0:5d}-{p.f1:<5d} {p.level:+5.0f} LU ({p.mode})  {p.desc}")
    print(f"wrote {os.path.join(AUD, 'music.wav')} (before ducking)")


if __name__ == "__main__":
    main()
