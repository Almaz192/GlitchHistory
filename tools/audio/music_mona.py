# Video 02 "Mona Lisa" music: ALL ORIGINAL, synthesized here (own additive pizzicato strings, a three-reed "musette"
# accordion, celesta / music box, string pads with tremolo, a lute-like pluck, a mandolin tremolo, felt pulses, an
# additive piano, drones and glass). No real songs, melodies or samples: the waltz theme below is written here (a
# generic minor-key 3/4 contour), chord moves are common-practice. Parts are timed to the edit (beats_mona.py) and
# levelled against the voice; mix_mona.py ducks them under the voice. Voices copied from music_onoda.py (pad, drone,
# glass, hollow, felt, piano) + the new period instruments.
# v2 (2026-11-30, the ~64 s cut): every frame comes from sfx_mona.T() (a word anchor, or the shot files' beat when exported).
#   hook      the 1911 morning: high A-E strings, the theme on celesta, a low swell as the camera pushes into her face
#   heist     "a man in a white work coat, lifted the painting": a light Parisian waltz (pizzicato oom-pah-pah +
#             musette accordion, the theme on the accordion); stops dead on "locked"
#   locked    held tension (tremolo, ticking pizz) while the worker comes -> relief (A major) as the door opens
#   chase     the day passes (dreamy celesta waltz) -> stinger on "found", a cold drone on the hooks; the police: a tense
#             pizzicato ostinato, a wry pluck on "Picasso"; the seasons: cold celesta arpeggios, rising to the dusk roofs
#   attic     intimate accordion + celesta over the roofs and into the attic; a warm swell on the false bottom
#   trip      travel waltz on the train; Florence (mandolin tremolo, F major) darkening with the dealer; tension rising
#             with the boots outside - cut on the first knock; a stinger as the door opens on the police
#   prison    a sparse piano in the cell, a warm swell as the door opens, dissolving into the salon light
#   twist     wonder + the waltz for the visitors, a pizzicato build for the newspapers, the theme in C major on "the
#             most famous painting on Earth", up a step into "the beginning"
#   name      glass for the reflection, hush for the name, a bloom on the padlock, a celesta reprise under "subscribe";
#             cut by the alarm
#   cliff     no melody: a low rising tension drone under the alarm, a hit on the shatter, out with the black
#   python tools/audio/music_mona.py   -> videos/02-monalisa/audio/music.wav (before ducking) + part levels
import hashlib
import os
import sys
import numpy as np
from dsp import SR, TAU, ns, tt, rng, dbg, lp, hp, bp, peq, pan, st, place, fades, make_ir, convolve_st, integrated, momentary_max, colored, \
    smooth_noise, phase, write_wav
import beats_mona

BT = beats_mona.Beats()
B = BT.B
SH = BT.shot
FPS = beats_mona.FPS
N = ns(BT.DUR)
TOTAL = BT.TOTAL
HERE = os.path.dirname(os.path.abspath(__file__))
AUD = beats_mona.AUD
END_FADE = 0.8
LEVEL_OFFSET = 11.0         # dB on every part level below (the score sits this much closer to the voice)


def S(f):
    return f / FPS


def m2f(m):
    return 440.0 * 2 ** ((m - 69) / 12.0)


NOTE = {"C": 0, "C#": 1, "Db": 1, "D": 2, "D#": 3, "Eb": 3, "E": 4, "F": 5, "F#": 6, "Gb": 6, "G": 7, "G#": 8, "Ab": 8, "A": 9, "A#": 10, "Bb": 10, "B": 11}


def nm(s):
    """'D3' -> midi"""
    return 12 * (int(s[-1]) + 1) + NOTE[s[:-1]]


def hz(s):
    return m2f(nm(s)) if isinstance(s, str) else float(s)


def tr(s, k):
    """transpose a note name by k semitones (returns a frequency)"""
    return m2f(nm(s) + k)


# ================================================================ voices (copied from music_onoda.py)
_TABLES = {}


def wt_osc(f, weights, r, ph0=None):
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


def pad_note(f0, dur, r, att=1.5, rel=2.0, warm=900.0, detune=6.0, voices=3, air=0.0, trem=0.0, trem_hz=7.5):
    """a soft string-like pad note: detuned band-limited saws through a warm roll-off, stereo; trem = bowed tremolo"""
    n = ns(dur + rel)
    t = np.arange(n) / SR
    K = max(1, int(min(28, 5000 / f0)))
    w = np.array([(1 / k) / (1 + (k * f0 / warm) ** 2) for k in range(1, K + 1)])
    out = np.zeros((2, n))
    for vi in range(voices):
        dc = (vi - (voices - 1) / 2) * detune * 2 / max(1, voices - 1)
        cents = dc + 2.5 * np.sin(TAU * r.uniform(0.1, 0.3) * t + r.uniform(0, TAU))
        y = wt_osc(f0 * 2 ** (cents / 1200), w, r)
        if trem:
            y = y * (1 - trem + trem * (0.5 + 0.5 * np.sin(TAU * trem_hz * r.uniform(0.95, 1.05) * t + r.uniform(0, TAU))) ** 2)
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
    ys = [pad_note(hz(x), dur, r, **kw) for x in notes]
    n = max(y.shape[1] for y in ys)
    out = np.zeros((2, n))
    for y in ys:
        out[:, :y.shape[1]] += y
    return out / np.sqrt(len(ys))


def drone(f, dur, r, att=2.0, rel=2.5, beat=0.15):
    n = ns(dur + rel)
    t = np.arange(n) / SR
    y = np.sin(TAU * f * t) + 0.5 * np.sin(TAU * (f + beat) * t + 1.0) + 0.25 * np.sin(TAU * 2 * f * t + 0.3) + 0.06 * np.sin(TAU * 3 * f * t)
    e = np.clip(t / att, 0, 1) ** 2 * np.clip((dur + rel - t) / rel, 0, 1) ** 1.5
    return st(y * e)


def glass(freqs, dur, r, att=2.5, rel=1.5):
    n = ns(dur + rel)
    t = np.arange(n) / SR
    out = np.zeros((2, n))
    for f in freqs:
        tr_ = 0.65 + 0.35 * np.sin(TAU * r.uniform(0.15, 0.5) * t + r.uniform(0, TAU))
        y = (np.sin(TAU * f * t) + 0.15 * np.sin(TAU * 2.01 * f * t)) * tr_
        out += pan(y, r.uniform(-0.6, 0.6))
    e = np.clip(t / att, 0, 1) ** 2 * np.clip((dur + rel - t) / rel, 0, 1)
    return out * e[None, :] / np.sqrt(len(freqs))


def hollow(f, dur, r, att=0.25, tau=1.6):
    n = ns(dur)
    t = np.arange(n) / SR
    y = np.sin(TAU * f * t) + 0.33 * np.sin(TAU * 3 * f * t + 0.4) + 0.12 * np.sin(TAU * 5 * f * t + 1.1) + 0.05 * np.sin(TAU * 7 * f * t)
    y = y * (1 + 0.04 * np.sin(TAU * 4.5 * t))
    br = bp(colored(n, r, 0.5), f * 2.5, f * 7, 1) * 0.15
    e = np.clip(t / att, 0, 1) ** 1.5 * np.exp(-np.maximum(t - att, 0) / tau)
    return fades(st((y + br) * e), 0.002, 0.4)


def felt(f, r, vel=0.5, dur=1.6):
    t = tt(dur)
    y = sum((1 / k ** 1.6) * np.exp(-t / (0.5 / k)) * np.sin(TAU * k * f * t + r.uniform(0, TAU)) for k in range(1, 7))
    y += lp(r.standard_normal(len(t)), 400, 2) * np.exp(-t / 0.01) * 0.25
    return fades(lp(y, 1200, 1) * vel * np.clip(t / 0.006, 0, 1), 0.0005, 0.3)


def piano(f, dur, r, vel=0.45, rel=0.35):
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


# ================================================================ new period voices
def pizz(f, r, vel=0.6, bright=0.5, dur=None):
    """a pizzicato string: plucked partials (pluck position comb) with fast-decaying highs, a finger thump, a woody
    body (peaks ~280 Hz / ~2.6 kHz). Mono."""
    d = dur or float(np.clip(0.9 * (220 / f) ** 0.5, 0.35, 1.3))
    t = tt(d)
    K = int(min(24, 7000 / f))
    pos = r.uniform(0.11, 0.16)
    y = np.zeros(len(t))
    tau0 = 0.55 * (220 / f) ** 0.6
    for k in range(1, K + 1):
        ak = abs(np.sin(np.pi * k * pos)) / k ** (1.3 - 0.5 * bright)
        y += ak * np.exp(-t / (tau0 / (1 + 0.35 * (k - 1)))) * np.sin(TAU * k * f * (1 + 0.0004 * k) * t + r.uniform(0, TAU))
    y += lp(r.standard_normal(len(t)), 900, 2) * np.exp(-t / 0.006) * 0.15
    y = peq(peq(y, 280, 4, 1.2), 2600, 2, 1.0)
    return fades(y * vel * np.clip(t / 0.0015, 0, 1), 0.0003, 0.08)


REED = np.array([1.0, 0.78, 0.62, 0.5, 0.42, 0.33, 0.27, 0.2, 0.16, 0.12, 0.09, 0.07, 0.05, 0.04])


def accordion(f, dur, r, vel=0.5, att=0.045, rel=0.12, cents=(-13.0, 0.0, 12.0), stac=False):
    """a three-reed musette accordion note ('wet' tuning beats), bellows swell, a little air; stereo"""
    n = ns(dur + rel)
    t = np.arange(n) / SR
    K = int(min(len(REED), 6000 / f))
    w = REED[:K]
    out = np.zeros((2, n))
    for i, c in enumerate(cents):
        ff = f * 2 ** ((c + 1.5 * smooth_noise(n, r, 0.8)) / 1200)
        y = wt_osc(ff, w, r)
        out += pan(y, (-0.35, 0.0, 0.35)[i % 3])
    out = peq(lp(out, 4800, 1), 1150, 4, 0.9) / len(cents)
    out += 0.02 * bp(np.stack([colored(n, r, 0.6), colored(n, r, 0.6)]), 1500, 6000, 1)
    e = np.clip(t / att, 0, 1) ** 1.5 * (1 + 0.06 * np.sin(TAU * 0.8 * t))
    d = ns(dur)
    e[d:] *= np.exp(-np.arange(n - d) / SR / (rel / 3))
    if stac:
        e *= np.exp(-t / max(dur * 0.8, 0.05))
    return out * e[None, :] * vel


def celesta(f, r, vel=0.4, dur=1.8, box=False):
    """celesta (struck steel bar over a resonator) or a music box (box=True: thinner, brighter, shorter); mono"""
    t = tt(dur)
    parts = [(1.0, 1.0, 1.4), (4.0, 0.12, 0.25), (9.9, 0.04, 0.08)] if not box else [(1.0, 1.0, 0.9), (2.0, 0.25, 0.35), (5.4, 0.18, 0.12), (8.9, 0.06, 0.05)]
    y = np.zeros(len(t))
    for m, a, tau in parts:
        if f * m < SR * 0.45:
            y += a * np.exp(-t / tau) * np.sin(TAU * f * m * t + r.uniform(0, TAU))
    y += bp(r.standard_normal(len(t)), 2000, 9000, 1) * np.exp(-t / 0.0015) * (0.05 if not box else 0.12)
    return fades(y * vel * np.clip(t / 0.001, 0, 1), 0.0003, 0.1)


def lute(f, r, vel=0.5, dur=1.4):
    """a lute-like pluck (brighter pluck position, nasal body, double course)"""
    y = pizz(f, r, vel, 0.9, dur) + 0.5 * pizz(f * 1.002, r, vel, 0.9, dur)
    return peq(y, 900, 3, 1.5) * 0.7


def mandolin(f, dur, r, vel=0.4, rate=13.0):
    """mandolin tremolo: fast repeated light plucks on a double course"""
    n = ns(dur + 0.4)
    y = np.zeros(n)
    k = 0
    while k / rate < dur:
        tm = k / rate * r.uniform(0.98, 1.02)
        a = vel * (0.75 + 0.25 * (k % 2)) * (1 - 0.15 * (k / rate) / dur)
        x = pizz(f * (1.0015 if k % 2 else 1.0), r, a, 0.95, 0.35)
        i = ns(tm)
        m = min(len(x), n - i)
        if m > 0:
            y[i:i + m] += x[:m]
        k += 1
    return y


def brush(r, vel=0.4, dur=0.18):
    """a soft brush tap on a snare (the toy march)"""
    t = tt(dur)
    y = bp(r.standard_normal(len(t)), 1500, 7000, 1) * np.exp(-t / 0.035) + bp(r.standard_normal(len(t)), 180, 400, 1) * np.exp(-t / 0.02) * 0.5
    return fades(y * vel, 0.001, 0.03)


def sub_hit(f, r, vel=1.0, dur=2.0):
    """a soft cinematic low hit (sub with a pitch drop, felt body)"""
    t = tt(dur)
    y = np.sin(phase(f * (1 + 0.5 * np.exp(-t / 0.04)))) * np.exp(-t / 0.6) + 0.3 * np.sin(phase(2 * f * (1 + 0.3 * np.exp(-t / 0.03)))) * np.exp(-t / 0.3)
    y += lp(r.standard_normal(len(t)), 200, 2) * np.exp(-t / 0.03) * 0.4
    return fades(y * vel, 0.001, 0.3)


# ================================================================ part container
class Part:
    """a stereo buffer for frames [f0, f1) (+ tail s); level = LU vs the voice; mode 'int' (integrated) or 'mom' (max momentary)"""

    def __init__(self, name, f0, f1, level, mode="int", tail=0.0, desc="", verb=0.3):
        self.name, self.f0, self.f1, self.level, self.mode, self.desc, self.verb = name, int(f0), int(f1), level, mode, desc, verb
        self.t0 = S(f0)
        self.x = np.zeros((2, ns(S(f1 - f0) + tail)))

    def put(self, sig, frame, gain=1.0, p=0.0, sec=False):
        sig = np.asarray(sig, float)
        sig = pan(sig, p) if sig.ndim == 1 else sig
        t = frame if sec else S(frame)
        place(self.x, sig, t - self.t0, gain)

    def gain_curve(self, pts):
        t = self.t0 + np.arange(self.x.shape[1]) / SR
        self.x *= np.interp(t, [S(p[0]) for p in pts], [p[1] for p in pts])[None, :]


def chords_into(P, seq, end, r, gain=1.0, x=0.6, **kw):
    kw.pop("att", None)
    for i, (f, notes) in enumerate(seq):
        f1 = seq[i + 1][0] if i + 1 < len(seq) else end
        P.put(chord_pad(notes, S(f1 - f) + 2 * x, r, att=2 * x, **kw), f - x * FPS, gain)


# ================================================================ the theme (original): A minor waltz, 8 bars of 3/4
# (bar, beat, note, beats)
THEME = [(0, 0, "E5", 2), (0, 2, "C5", 1), (1, 0, "B4", 1), (1, 1, "A4", 1), (1, 2, "B4", 1), (2, 0, "C5", 2), (2, 2, "A4", 1), (3, 0, "E4", 3),
         (4, 0, "F4", 1), (4, 1, "A4", 1), (4, 2, "D5", 1), (5, 0, "C5", 2), (5, 2, "B4", 1), (6, 0, "A4", 1), (6, 1, "G#4", 1), (6, 2, "B4", 1), (7, 0, "A4", 3)]
THEME_CH = [("A2", ["A3", "C4", "E4"]), ("E2", ["G#3", "B3", "D4"]), ("A2", ["A3", "C4", "E4"]), ("A2", ["A3", "C4", "E4"]),
            ("D2", ["A3", "D4", "F4"]), ("A2", ["A3", "C4", "E4"]), ("E2", ["G#3", "B3", "D4"]), ("A2", ["A3", "C4", "E4"])]
# its major-key relative (the same contour lifted into C major) for the triumph / the reprises
THEME_C = [(0, 0, "G5", 2), (0, 2, "E5", 1), (1, 0, "D5", 1), (1, 1, "C5", 1), (1, 2, "D5", 1), (2, 0, "E5", 1), (2, 1, "F5", 1), (2, 2, "A5", 1), (3, 0, "G5", 3)]
THEME_C_CH = [("C2", ["G3", "C4", "E4"]), ("G1", ["G3", "B3", "F4"]), ("F2", ["A3", "C4", "F4"]), ("C2", ["G3", "C4", "E4"])]


def melody(P, f0, bar, notes, r, inst="accordion", vel=0.5, k=0, bars=None, p=0.15, legato=1.0):
    """play THEME-like notes [(bar, beat, note, beats)] from frame f0 with `bar` frames per bar, transposed k semitones"""
    beat = bar / 3
    for b, bt, nt, L in notes:
        if bars is not None and b not in bars:
            continue
        f = f0 + b * bar + bt * beat
        fq = tr(nt, k)
        d = S(L * beat) * legato
        if inst == "accordion":
            P.put(accordion(fq, d, r, vel), f, p=p)
        elif inst == "celesta":
            P.put(celesta(fq, r, vel, max(1.2, d + 0.6)), f, p=p)
        elif inst == "box":
            P.put(celesta(fq, r, vel, max(0.9, d + 0.3), box=True), f, p=p)
        elif inst == "mandolin":
            P.put(mandolin(fq, d * 0.95, r, vel), f, p=p)
        elif inst == "strings":
            P.put(chord_pad([fq], d + 0.2, r, att=0.12, rel=0.6, warm=2200, detune=7), f, gain=vel * 2)
        elif inst == "pizz":
            P.put(pizz(fq, r, vel, 0.6), f, p=p)
        elif inst == "piano":
            P.put(piano(fq, d + 0.1, r, vel), f, p=p)


def waltz(P, f0, bar, chords, r, k=0, bass="pizz", comp="accordion", vel=0.5, comp_vel=0.35, swing=0.0):
    """oom-pah-pah from frame f0: chords = [(bass note, [chord notes])] one per bar; bass on 1, chord stabs on 2 and 3"""
    beat = bar / 3
    for i, (bn, ch) in enumerate(chords):
        f = f0 + i * bar
        if bn:
            P.put(pizz(tr(bn, k), r, vel, 0.4) if bass == "pizz" else felt(tr(bn, k), r, vel), f, p=-0.2)
        for j in (1, 2):
            fj = f + j * beat + (swing * beat if j == 2 else 0)
            if comp == "accordion":
                for x in ch:
                    P.put(accordion(tr(x, k), S(beat) * 0.5, r, comp_vel / len(ch) ** 0.5, 0.012, 0.06, stac=True), fj, p=0.1)
            elif comp == "pizz":
                for x in ch:
                    P.put(pizz(tr(x, k), r, comp_vel / len(ch) ** 0.5, 0.5, 0.4), fj, p=0.2)
            elif comp == "box":
                for x in ch[:2]:
                    P.put(celesta(tr(x, k) * 2, r, comp_vel * 0.5, 0.6, box=True), fj, p=0.25)


# ================================================================ the parts (v2: the ~64 s cut; every frame from sfx_mona.T(): a word anchor,
# or the shot files' own beat when the edit exports it)
from sfx_mona import TT as TM  # noqa: E402  (the shared v2 timeline of the sound)
SEG = BT.SEG


def hook():
    r = rng(1)
    t = TM
    end = SEG["theft"]
    P = Part("hook", 0, end + 14, -25, desc="morning mystery: high A-E strings, the theme on celesta (bars 1-4), a low tense swell as the camera pushes into her face, dissolving")
    P.put(chord_pad(["A3", "E4", "A4"], S(end - 10), r, att=0.4, rel=0.8, warm=1500, air=0.1), 0, 0.8)
    P.put(chord_pad(["A2", "E3"], S(end - 10), r, att=0.8, rel=0.8, warm=700), 0, 0.6)
    melody(P, t["out"] - 6, 33, THEME, r, "celesta", 0.35, bars=[0, 1, 2, 3])
    sw0 = t["push"] - 10
    P.put(chord_pad(["D3", "Eb3", "A3", "Bb3"], S(end - sw0), r, att=S(end - sw0) * 0.7, rel=0.5, warm=900, trem=0.5), sw0, 1.0)
    P.put(drone(hz("A1"), S(end - sw0), r, att=0.6, rel=0.5), sw0, 0.7)
    P.gain_curve([(0, 0.0), (6, 0.7), (t["out"], 1.0), (t["shut"] + 6, 1.0), (end + 4, 0.3), (end + 14, 0.0)])
    return [P]


def heist():
    r = rng(2)
    t = TM
    s0, lk = SEG["theft"] + 6, t["locked"] + 6
    bar = (lk - s0) / 4
    P = Part("heist_waltz", s0 - 12, lk + 4, -24, desc=f"the theft: a light Parisian waltz (pizzicato oom-pah-pah, musette accordion stabs, bar {bar:.1f} frames), the theme on the accordion; stops dead on 'locked'")
    P.put(pizz(hz("E3"), r, 0.5), s0 - 2 * bar / 3)
    P.put(pizz(hz("G#3"), r, 0.45), s0 - bar / 3)
    waltz(P, s0, bar, [THEME_CH[0], THEME_CH[1], ("D2", ["A3", "D4", "F4"]), ("E2", ["G#3", "B3", "D4"])], r, 0, "pizz", "accordion", 0.55, 0.38)
    melody(P, s0, bar, THEME, r, "accordion", 0.32, bars=[0, 1, 2, 3])
    for i, nt in enumerate(["A3", "B3", "C4", "D4", "E4", "F4"]):
        P.put(pizz(hz(nt), r, 0.35, 0.7), t["up"] + i * bar / 3, p=0.3)
    P.gain_curve([(s0 - 12, 0.0), (s0, 1.0), (lk - 2, 1.0), (lk, 0.0), (lk + 4, 0.0)])
    end = SEG["chase"]
    T = Part("locked", lk - 2, end + 16, -24, desc="'locked': a held tremolo cluster + ticking pizz while the worker comes; relief (A major swell) as the door opens, into the street light")
    T.put(chord_pad(["E3", "F3", "B3", "E4"], S(t["opened"] - lk) + 0.3, r, att=0.06, rel=0.5, warm=1300, trem=0.6), lk)
    T.put(pizz(hz("E2"), r, 0.9, 0.3), lk)
    T.put(sub_hit(41.2, r, 0.8, 1.6), lk)
    f = lk + bar / 3
    while f < t["key"]:
        T.put(pizz(hz("E2"), r, 0.25, 0.3, 0.3), f, p=-0.2)
        f += bar / 3
    o = t["opened"]
    T.put(chord_pad(["A2", "E3", "A3", "C#4", "E4"], S(end - o) + 0.6, r, att=0.5, rel=0.8, warm=1800, detune=8), o - 4)
    T.put(glass([hz("E6"), hz("A6")], S(end - o), r, att=0.6, rel=0.5), o, 0.3)
    T.put(celesta(hz("C#6"), r, 0.35), t["relief"])
    T.put(celesta(hz("E6"), r, 0.3), t["relief"] + 8)
    T.gain_curve([(lk - 2, 0.0), (lk, 1.0), (t["key"], 0.7), (o, 0.9), (end, 1.0), (end + 16, 0.0)])
    return [P, T]


def chase():
    r = rng(3)
    t = TM
    c0, trunk = SEG["chase"], SEG["trunk"]
    P = Part("day_waltz", c0 - 6, t["found"] + 2, -26, desc="'nobody noticed for a whole day': the waltz again, dreamy on celesta + soft pizz")
    bar = (t["found"] - c0) / 2.4
    waltz(P, c0, bar, [THEME_CH[0], THEME_CH[1], THEME_CH[2]], r, 0, "pizz", "box", 0.4, 0.4)
    melody(P, c0, bar, THEME, r, "celesta", 0.3, bars=[0, 1, 2])
    P.gain_curve([(c0 - 6, 0.0), (c0 + 6, 1.0), (t["found"] - 3, 0.9), (t["found"] + 2, 0.0)])
    F = Part("found", t["found"] - 2, t["poet"] + 4, -20, mode="mom", desc="'found four empty hooks': a stinger (tremolo cluster + low hit + piano), a cold drone on the hooks")
    F.put(chord_pad(["D3", "Eb3", "A3", "Bb3", "Eb4"], S(t["poet"] - t["found"]), r, att=0.05, rel=0.3, warm=1600, trem=0.7, trem_hz=9.0), t["found"])
    F.put(sub_hit(38.9, r, 1.0, 2.0), t["found"])
    F.put(piano(hz("D2"), 2.0, r, 0.6), t["found"], p=-0.2)
    F.put(drone(hz("D2"), S(t["poet"] - t["hooks"]), r, att=0.5, rel=0.3), t["hooks"] - 4, 0.6)
    F.gain_curve([(t["found"] - 2, 1.0), (t["found"] + 30, 0.55), (t["hooks"], 0.6), (t["poet"] - 4, 0.5), (t["poet"] + 4, 0.0)])
    Q = Part("police", t["poet"] - 12, t["seasons"] + 6, -25, desc="the police: a tense pizzicato ostinato in D minor under tremolo strings; a wry two-note pluck on 'Picasso'")
    seq = ["D2", "A2", "D3", "A2", "F2", "A2", "D3", "C3", "Bb1", "F2", "Bb2", "F2", "A1", "E2", "A2", "C#3"]
    f, k = t["poet"] - 10, 0
    while f < t["seasons"] - 4:
        Q.put(pizz(hz(seq[k % len(seq)]), r, 0.5 if k % 4 == 0 else 0.35, 0.4), f, p=-0.15)
        f += 12
        k += 1
    chords_into(Q, [(t["poet"] - 10, ["D3", "F3", "A3"]), (t["young"], ["Bb2", "D3", "F3"]), (t["card"], ["A2", "C#3", "E3"])], t["seasons"], r, 0.8, att=0.3, rel=0.4,
                warm=1200, trem=0.5)
    Q.put(pizz(hz("D4"), r, 0.5, 0.7), t["card"] + 4, p=0.3)
    Q.put(pizz(hz("A4"), r, 0.55, 0.8), t["card"] + 8, p=0.3)
    Q.gain_curve([(t["poet"] - 12, 0.0), (t["poet"] - 4, 1.0), (t["seasons"] - 4, 1.0), (t["seasons"] + 6, 0.0)])
    W = Part("seasons", t["seasons"] - 4, trunk + 14, -25, desc="'for two years the trail went cold': a two-note shrug as the trail goes cold, cold celesta arpeggios racing round the seasons, a slow rising pad up to the dusk roofs")
    W.put(pizz(hz("F4"), r, 0.5, 0.6), t["seasons"] + 2, p=0.2)
    W.put(pizz(hz("C4"), r, 0.45, 0.6), t["seasons"] + 9, p=0.2)
    arp = [["A4", "C5", "E5", "A5"], ["F4", "A4", "C5", "F5"], ["C4", "E4", "G4", "C5"], ["E4", "G#4", "B4", "E5"]]
    f, k = t["seasons"], 0
    while f < t["rise"] + 6:
        ch = arp[(k // 4) % 4]
        W.put(celesta(hz(ch[k % 4]), r, 0.3, 1.2), f, p=-0.3 + 0.2 * (k % 4))
        f += 5.0
        k += 1
    chords_into(W, [(t["seasons"], ["A2", "E3", "A3", "C4"]), (t["winter"], ["F2", "C3", "A3", "C4"]), (t["rise"], ["C3", "G3", "C4", "E4"]), (trunk, ["F2", "C3", "A3", "C4", "E4"])],
                trunk + 12, r, 0.7, att=0.4, rel=0.5, warm=1500)
    W.put(glass([hz("E6"), hz("B6")], S(20), r, att=0.3, rel=0.6), t["winter"] - 4, 0.25)
    W.gain_curve([(t["seasons"] - 4, 0.0), (t["seasons"] + 6, 1.0), (t["rise"], 1.0), (trunk, 1.1), (trunk + 14, 0.0)])
    return [P, F, Q, W]


def attic():
    r = rng(4)
    t = TM
    a0, a1 = SEG["trunk"], SEG["trap"]
    A = Part("attic", a0 - 4, a1 + 8, -26, desc="'all that time…': intimate soft accordion chords + sparse celesta over the dusk roofs and into the attic; a warm swell (F maj7, glass) as the false bottom shows her")
    seq = [(a0, ["F2", "C3", "A3", "C4", "E4"]), (t["window"], ["A2", "E3", "A3", "B3", "C4"]), (t["lid"] - 10, ["D3", "F3", "A3", "C4"]), (t["board"], ["F2", "C3", "E3", "A3", "C4"])]
    for i, (f, ch) in enumerate(seq):
        f1 = seq[i + 1][0] if i + 1 < len(seq) else a1
        for x in ch:
            A.put(accordion(hz(x), S(f1 - f) + 0.25, r, 0.16, 0.4, 0.3), f)
    for f, nt in ((a0 + 10, "E5"), (a0 + 34, "C5"), (t["window"] + 8, "B4"), (t["window"] + 30, "A4"), (t["lid"], "E5")):
        A.put(celesta(hz(nt), r, 0.3), f, p=0.2)
    A.put(chord_pad(["F3", "A3", "C4", "E4", "A4"], S(a1 - t["board"]) + 0.3, r, att=0.5, rel=0.5, warm=1800, detune=8), t["board"] + 2, 1.2)
    A.put(glass([hz("C6"), hz("E6"), hz("A6")], S(a1 - t["board"]), r, att=0.4, rel=0.5), t["board"] + 6, 0.4)
    A.gain_curve([(a0 - 4, 0.0), (a0 + 10, 0.9), (t["board"], 1.0), (t["board"] + 14, 1.4), (a1 - 6, 1.2), (a1 + 8, 0.0)])
    return [A]


def trip():
    r = rng(5)
    t = TM
    tr0, flo, pr = t["train"], t["florence"], SEG.get("prison", t["open"] - 10)
    P = Part("train_waltz", tr0 - 2, flo + 16, -24, desc="1913: a brisk travel waltz on the train (pizz + accordion, A minor -> C)")
    bar = 26
    waltz(P, tr0, bar, [THEME_CH[0], ("C2", ["G3", "C4", "E4"]), ("G1", ["G3", "B3", "D4"]), ("C2", ["G3", "C4", "E4"])], r, 0, "pizz", "accordion", 0.55, 0.36)
    melody(P, tr0, bar, THEME, r, "accordion", 0.28, bars=[0, 1])
    P.gain_curve([(tr0 - 2, 0.0), (tr0 + 4, 1.0), (flo, 0.8), (flo + 16, 0.0)])
    F = Part("florence", flo - 4, t["later"] + 14, -25, desc="Florence: the theme in F major on a mandolin tremolo over strings; it darkens with 'the art dealer brought a museum director' (Dm, Bb, A)")
    chords_into(F, [(flo, ["F2", "C3", "A3", "C4"]), (flo + 30, ["C2", "G3", "C4", "E4"]), (t["dealer"] - 6, ["D2", "A2", "D3", "F3"]),
                    (t["director"], ["Bb1", "F2", "D3", "F3"]), (t["director"] + 24, ["A1", "E2", "C#3", "E3"])], t["later"] + 12, r, 0.8, att=0.5, rel=0.6, warm=1100)
    melody(F, flo + 6, 22, [x for x in THEME_C if x[0] < 3], r, "mandolin", 0.3, k=5 - 12, p=0.3)
    F.gain_curve([(flo - 4, 0.0), (flo + 8, 1.0), (t["director"], 1.0), (t["later"], 0.7), (t["later"] + 14, 0.0)])
    K = Part("knock_tension", t["later"], t["knock"] + 1, -25, desc="'a few hours later': a quiet held Dm, then the tension rises with the boots outside - cut dead on the first knock")
    K.put(chord_pad(["D3", "F3", "A3"], S(t["feet"] - t["later"]) + 0.4, r, att=0.6, rel=0.3, warm=900), t["later"])
    K.put(chord_pad(["D3", "Eb3", "A3", "Bb3"], S(t["knock"] - t["feet"]) + 0.6, r, att=0.4, rel=0.05, warm=1500, trem=0.7, trem_hz=10.0), t["feet"] - 16)
    K.put(drone(hz("D2"), S(t["knock"] - t["feet"]) + 0.5, r, att=0.3, rel=0.05), t["feet"] - 16, 0.7)
    K.gain_curve([(t["later"], 0.0), (t["later"] + 14, 0.8), (t["feet"], 0.8), (t["knock"] - 2, 1.5), (t["knock"], 0.0), (t["knock"] + 1, 0.0)])
    D = Part("door_stinger", t["flood"] - 2, pr + 10, -18, mode="mom", desc="the door opens on the police: a stinger (low hit + a bright string cluster) fading into the cell")
    D.put(sub_hit(36.7, r, 1.0, 1.6), t["flood"])
    D.put(chord_pad(["D4", "E4", "A4", "D5"], S(pr - t["flood"]) + 0.3, r, att=0.3, rel=0.5, warm=2400, trem=0.3), t["flood"])
    D.gain_curve([(t["flood"] - 2, 1.0), (pr, 0.8), (pr + 10, 0.0)])
    return [P, F, K, D]


def prison():
    r = rng(6)
    t = TM
    pr, tw = SEG.get("prison", t["open"] - 10), SEG["twist"]
    Pz = Part("prison", pr, tw + 16, -25, desc="'the thief served only seven months': a sparse low piano in the cell (A minor), then a warm C(add9) swell as the door opens - dissolving into the salon light")
    Pz.put(piano(hz("A1"), 1.6, r, 0.5), pr + 2, p=-0.3)
    Pz.put(piano(hz("E3"), 1.2, r, 0.35), pr + 6, p=0.0)
    Pz.put(piano(hz("C4"), 1.2, r, 0.3), pr + 10, p=0.2)
    o = t["open"]
    Pz.put(chord_pad(["C3", "G3", "C4", "D4", "E4", "G4"], S(tw - o) + 0.8, r, att=S(tw - o) * 0.6, rel=0.8, warm=2200, air=0.08), o)
    Pz.put(glass([hz("G6"), hz("D7")], S(tw - o) + 0.4, r, att=0.8, rel=0.6), o + 6, 0.3)
    Pz.gain_curve([(pr, 0.0), (pr + 2, 1.0), (o, 0.8), (tw - 4, 1.3), (tw + 16, 0.0)])
    return [Pz]


def twist():
    r = rng(7)
    t = TM
    tw, n0, n1 = SEG["twist"], t["news0"], t["news1"]
    V = Part("visitors", tw - 4, n0 + 6, -25, desc="'most visitors walked right past it': wonder (celesta, glass, Fmaj7) then the waltz on music box + soft pizz")
    V.put(chord_pad(["F2", "C3", "E3", "A3", "C4"], S(t["visitors"] - tw) + 0.4, r, att=0.6, rel=0.5, warm=1700, air=0.06), tw)
    V.put(glass([hz("E6"), hz("A6"), hz("C7")], S(t["visitors"] - tw), r, att=0.6, rel=0.5), tw, 0.3)
    bar = (n0 - t["visitors"]) / 2
    waltz(V, t["visitors"], bar, [THEME_CH[0], THEME_CH[1]], r, 0, "pizz", "box", 0.4, 0.45)
    melody(V, t["visitors"], bar, THEME, r, "box", 0.35, bars=[0, 1])
    V.gain_curve([(tw - 4, 0.0), (tw + 8, 1.0), (n0 - 6, 1.0), (n0 + 6, 0.0)])
    Nw = Part("newspapers", n0 - 2, n1 + 6, -24, desc="'newspapers all over the world': a pizzicato 8th-note build + accordion, rising Am -> C -> G -> D (unhurried)")
    seqs = [["A2", "E3", "A3", "C4"], ["C3", "G3", "C4", "E4"], ["G2", "D3", "G3", "B3"], ["D3", "A3", "D4", "F#4"]]
    seg = (n1 - n0) / 4
    f, k = n0, 0
    while f < n1 - 2:
        i = min(3, int((f - n0) / seg))
        Nw.put(pizz(hz(seqs[i][k % 4]), r, 0.4 + 0.1 * (k % 4 == 0), 0.6, 0.3), f, p=-0.4 + 0.25 * (k % 4))
        f += 6
        k += 1
    for i in range(4):
        Nw.put(chord_pad(seqs[i], S(seg) + 0.2, r, att=0.2, rel=0.3, warm=1600, trem=0.25), n0 + i * seg, 0.7)
        for x in seqs[i][1:]:
            Nw.put(accordion(hz(x) * 2, S(seg) * 0.9, r, 0.12, 0.1, 0.1), n0 + i * seg, p=0.2)
    Nw.gain_curve([(n0 - 2, 0.0), (n0 + 6, 0.8), (n1 - 4, 1.2), (n1 + 6, 0.0)])
    T = Part("famous", n1 - 2, t["beginning"] + 24, -21, desc="'the most famous painting on Earth': the theme in C major on strings + accordion over the waltz; up a step into 'the beginning' (D)")
    bar = (t["so"] - n1) / 3
    waltz(T, n1 + 1, bar, THEME_C_CH[:3], r, 0, "pizz", "accordion", 0.6, 0.4)
    melody(T, n1 + 1, bar, THEME_C, r, "strings", 0.5, k=-12, bars=[0, 1, 2])
    melody(T, n1 + 1, bar, THEME_C, r, "accordion", 0.25, k=-12, bars=[0, 1, 2])
    chords_into(T, [(n1 + 1, ["C3", "G3", "E4"]), (n1 + 1 + bar, ["B2", "G3", "D4"]), (n1 + 1 + 2 * bar, ["A2", "F3", "C4"]),
                    (t["so"], ["D3", "A3", "D4", "F#4"]), (t["so"] + 20, ["B2", "F#3", "D4", "F#4"]), (t["beginning"] - 6, ["G2", "D3", "B3", "D4", "E4"])],
                t["beginning"] + 22, r, 0.7, att=0.4, rel=0.6, warm=1900)
    T.put(glass([hz("D6"), hz("A6"), hz("E7")], S(t["beginning"] + 20 - t["so"]), r, att=0.8, rel=0.5), t["so"] + 6, 0.35)
    T.gain_curve([(n1 - 2, 0.0), (n1 + 2, 0.9), (t["earth"], 1.1), (t["so"], 0.9), (t["beginning"], 1.0), (t["beginning"] + 24, 0.0)])
    return [V, Nw, T]


def name():
    r = rng(8)
    t = TM
    G_ = Part("reflection", t["beginning"] + 10, t["R0"] + 6, -24, desc="'and the man who made it famous?': a soft D pad thinning to glass harmonics + a low D/Eb drone (the reflection in the case)")
    G_.put(chord_pad(["G2", "D3", "B3", "D4"], S(t["man"] - t["beginning"]), r, att=0.4, rel=0.6, warm=1400), t["beginning"] + 10, 0.8)
    G_.put(glass([hz("D6"), hz("Eb6"), hz("A6")], S(t["R0"] - t["man"]) + 0.4, r, att=0.6, rel=0.2), t["man"] - 6)
    G_.put(drone(hz("D2"), S(t["R0"] - t["man"]) + 0.4, r, att=0.5, rel=0.2), t["man"] - 6, 0.7)
    G_.put(chord_pad(["D3", "Eb3", "A3"], S(t["R0"] - t["man"]), r, att=0.6, rel=0.3, warm=900, trem=0.3), t["man"] - 4, 0.6)
    G_.gain_curve([(t["beginning"] + 10, 0.0), (t["beginning"] + 24, 0.8), (t["man"] + 4, 1.0), (t["R0"] - 2, 0.7), (t["R0"] + 6, 0.0)])
    H = Part("name_bloom", t["R0"] - 2, t["ALARM0"] + 1, -23, desc="'his name was…': a hush (low drone), a D(add9) bloom with piano on the padlock click, a soft celesta waltz reprise under 'like … subscribe' - cut by the alarm")
    CL = t["CLICK"]
    H.put(drone(hz("D2"), S(CL - t["R0"]), r, att=0.4, rel=0.2), t["R0"], 0.6)
    H.put(chord_pad(["D2", "A2", "E3", "F#3", "A3", "D4"], S(t["ALARM0"] - CL) + 0.3, r, att=0.25, rel=0.4, warm=1800), CL)
    for j, x in enumerate(["D2", "A2", "E3", "F#3", "A3", "E4"]):
        H.put(piano(hz(x), S(t["ALARM0"] - CL) - 0.2, r, 0.45 if j < 2 else 0.32), CL + j * 1.5, p=-0.3 + 0.12 * j)
    H.put(piano(hz("F#5"), 1.6, r, 0.35), t["CARD1"] - 4, p=0.3)
    bar = (t["ALARM0"] - t["like"]) / 3
    melody(H, t["like"], bar, THEME_C, r, "celesta", 0.3, k=2 - 12, bars=[0, 1, 2])
    for i in range(3):
        H.put(pizz(tr(THEME_C_CH[i][0], 2 + 12), r, 0.35, 0.4), t["like"] + i * bar, p=-0.2)
    H.gain_curve([(t["R0"] - 2, 0.0), (t["R0"] + 6, 0.8), (CL - 1, 0.8), (CL, 1.0), (t["like"], 0.85), (t["ALARM0"] - 1, 0.85), (t["ALARM0"], 0.0), (t["ALARM0"] + 1, 0.0)])
    return [G_, H]


def cliff():
    r = rng(9)
    t = TM
    A0, imp, ve = t["ALARM0"], t["impact"], t["voiceEnd"]
    P = Part("cliff_drone", A0, ve + 8, -26, desc="the alarm, 2025: no melody - a low tension drone (D1/D2 + an Eb cluster, slowly rising) under the bell; a hit + cluster on the shatter; cut at the black")
    d = S(ve + 4 - A0)
    P.put(drone(hz("D1"), d, r, att=0.3, rel=0.1, beat=0.3), A0)
    P.put(drone(hz("D2"), d, r, att=0.6, rel=0.1, beat=0.2), A0, 0.6)
    n = ns(d)
    tt_ = np.arange(n) / SR
    rise = 2 ** (tt_ / d * 3 / 12)
    cl = np.zeros(n)
    for nt in ("D3", "Eb3", "A3"):
        cl += wt_osc(hz(nt) * rise * (1 + 0.003 * np.sin(TAU * 0.3 * tt_)), np.array([1, 0.5, 0.33, 0.25, 0.2, 0.14, 0.1]), r)
    cl = lp(cl, 1600, 1) * np.clip(tt_ / 1.5, 0, 1) * (0.7 + 0.3 * (0.5 + 0.5 * np.sin(TAU * 6.5 * tt_)) ** 2) * 0.2
    P.put(st(cl), A0)
    P.put(sub_hit(36.7, r, 1.0, 1.8), imp)
    P.put(chord_pad(["D4", "Eb4", "G#4", "A4"], S(ve - imp), r, att=0.05, rel=0.1, warm=2600, trem=0.6, trem_hz=11.0), imp, 0.5)
    P.gain_curve([(A0, 0.0), (A0 + 2, 0.9), (imp - 2, 1.0), (imp, 1.2), (ve + 3, 1.2), (ve + 5, 0.0), (ve + 8, 0.0)])
    return [P]


PARTS = [hook, heist, chase, attic, trip, prison, twist, name, cliff]


def source_hash():
    h = hashlib.sha1()
    for f in ("music_mona.py", "dsp.py", "beats_mona.py", "sfx_mona_gen.py", "sfx_mona.py"):
        h.update(open(os.path.join(HERE, f), "rb").read())
    h.update(open(beats_mona.CACHE, "rb").read())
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
    wet = convolve_st(send, make_ir(rt60=2.6, seed=78, pre=0.022, hf=1.3, early=[(0.029, 0.3, -0.5), (0.053, 0.25, 0.5), (0.083, 0.2, 0.0)]))
    out = hp(dry + 0.5 * wet, 32, 2)
    tail = np.ones(N)
    k0 = N - ns(END_FADE)
    tail[k0:] = (0.5 + 0.5 * np.cos(np.pi * np.arange(N - k0) / (N - k0))) ** 1.5
    return fades(out * tail[None, :], 0.003, 0.003), parts


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:  # noqa
        pass
    import mix_mona
    v = st(mix_mona.voice_for_mix())
    m, parts = render(integrated(v), print)
    os.makedirs(AUD, exist_ok=True)
    write_wav(os.path.join(AUD, "music.wav"), m)
    for p in parts:
        print(f"{p.name:<16} {p.f0:5d}-{p.f1:<5d} {p.level:+5.0f} LU ({p.mode})  {p.desc}")
    print(f"wrote {os.path.join(AUD, 'music.wav')} (before ducking)")


if __name__ == "__main__":
    main()
