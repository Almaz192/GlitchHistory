# Video 03 "Yamaguchi" music: ALL ORIGINAL, synthesized here (the video-01 voices copied from music_onoda.py: wavetable
# string pads, sine drones, bowed glass, an additive piano). No real songs, melodies or samples; the chord moves are
# generic (A minor / C major), every line is written here. Tone (hard): a VERY quiet underscore, never over the bombs -
# silent or nearly so around the two flashes, no stingers - then a soft piano from the rhyme to the end, resolving over
# the two photographs. Every frame comes from sfx_yama.TT (the shot files' beats, else the word anchors).
#   morning   202-650   the Hiroshima bureau and street: sparse low pads (Am9 Fmaj7 C/E Dm9 ...), a glass note on the
#             hanko; thins to nothing before "flashed white"
#   (silence) the flash, the cloud, the wave
#   alive     808-866   'but he was alive': a faint low A drone with a far glass fifth
#   journey   866-1210  the train home and August 9: slow warm-sad pads (Dm Bb F C ... ), thinning out before the
#             window flashes again
#   (silence) the second flash, the harbour rumble
#   survived  1360-1430 a faint held pad as he gets up, leaning into the piano
#   piano     1420-1740 'one forgotten stamp': a soft piano in A minor -> C (Am F C/E G | Am F Gsus G | C(add9) on the
#             padlock), a few high notes over the photo prints, ringing out into the end; a very soft string bed under it
#   python tools/audio/music_yama.py   -> videos/03-yamaguchi/audio/music.wav (before ducking) + part levels
import hashlib
import os
import sys
import numpy as np
from dsp import SR, TAU, ns, tt, rng, dbg, lp, hp, bp, pan, st, place, fades, make_ir, convolve_st, integrated, momentary_max, colored,     smooth_noise, shape, phase, write_wav
import beats_yama

BT = beats_yama.Beats()
B = BT.B
SEG = BT.SEG
FPS = beats_yama.FPS
N = ns(BT.DUR)
TOTAL = BT.TOTAL
HERE = os.path.dirname(os.path.abspath(__file__))
AUD = beats_yama.AUD
END_FADE = 2.0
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
from sfx_yama import TT as TM  # noqa: E402  (the shared timeline of the sound)


def morning():
    """the bureau and the street: a very quiet, sparse underscore; out before the first flash"""
    r = rng(1)
    t = TM
    a, f1 = SEG["bureau"], t["flash1"]
    P = Part("morning", a - 20, f1 + 10, -31, desc="the Hiroshima morning: sparse low pads Am9 -> Fmaj7 ('a young ship engineer') -> C/E ('the last day') -> "
                                                   "Dm9 (the street) -> Esus4 ('forgotten his name stamp') -> Am(add9) (the stamp) -> Fmaj7 (he turns back); "
                                                   "gone before 'flashed white'")
    seq = [(a, ["A2", "E3", "B3", "C4"]), (t["roll0"], ["F2", "C3", "E3", "A3"]), (t["tear"], ["E2", "C3", "G3", "C4"]),
           (SEG["walk"], ["D2", "A2", "E3", "F3"]), (t["stop1"] - 6, ["E2", "B2", "A3", "B3"]), (t["stamp"], ["A2", "E3", "B3", "C4"]),
           (SEG["turn"], ["F2", "C3", "E3", "A3"])]
    chords_into(P, seq, f1, r, att=2.4, rel=1.0, warm=750)
    P.gain_curve([(a - 20, 0.0), (a + 30, 0.7), (t["roll0"], 0.9), (SEG["walk"], 0.8), (t["stamp"], 0.9), (SEG["turn"], 0.75), (f1 - 40, 0.45), (f1 - 8, 0.0), (f1 + 10, 0.0)])
    G = Part("stamp_glass", t["press"] - 4, t["press"] + 70, -24, mode="mom", desc="a soft high glass E on the stamp's red mark (insert)")
    G.put(glass([hz("E5"), hz("B5")], 1.8, r, att=0.15, rel=0.8), t["press"], 0.6)
    return [P, G]


def alive():
    r = rng(2)
    t = TM
    a = t["alive"]
    P = Part("alive", a - 10, SEG["train"] + 12, -32, desc="'but he was alive': a faint low A drone with a far glass fifth (no melody)")
    d = S(SEG["train"] + 6 - a)
    P.put(drone(hz("A1"), d, r, att=1.4, rel=0.4, beat=0.1), a)
    P.put(glass([hz("E5"), hz("A5")], d, r, att=1.2, rel=0.4), a + 10, 0.3)
    P.gain_curve([(a - 10, 0.0), (a + 20, 0.8), (t["aliveW"], 1.0), (SEG["train"], 0.7), (SEG["train"] + 12, 0.0)])
    return [P]


def journey():
    r = rng(3)
    t = TM
    a, f2 = t["coast"], t["flash2"]
    P = Part("journey", a - 10, f2 + 6, -31, desc="the train home and August 9: slow warm-sad pads Dm -> Bb (the carriage) -> F ('August ninth') -> "
                                                  "C/E (the colleagues look up) -> Dm ('telling his boss') -> Bb ('one bomb') -> Gm7 ('a whole city') -> "
                                                  "A-sus (the boss); thins out before the window flashes")
    seq = [(a, ["D2", "A2", "D3", "F3"]), (t["cabin"], ["Bb1", "F2", "D3", "F3"]), (t["ninth"], ["F2", "C3", "F3", "A3"]),
           (t["look"], ["E2", "C3", "G3", "C4"]), (t["tell"], ["D2", "A2", "D3", "F3"]), (t["one"], ["Bb1", "F2", "D3", "F3"]),
           (t["city"], ["G1", "D2", "Bb2", "F3"]), (t["boss"], ["A1", "E2", "D3", "E3"])]
    chords_into(P, seq, f2, r, att=2.4, rel=1.0, warm=800)
    P.gain_curve([(a - 10, 0.0), (a + 20, 0.75), (t["cabin"], 0.9), (t["ninth"], 0.8), (t["look"], 0.95), (t["tell"], 0.85), (t["boss"], 0.7),
                  (t["crazy"], 0.45), (f2 - 10, 0.0), (f2 + 6, 0.0)])
    return [P]


def survived():
    r = rng(4)
    t = TM
    a, e = t["after"] + 16, t["rhyme"]
    P = Part("survived", a, e + 24, -32, desc="'and again, he survived': a faint held A-minor(add9) pad as he gets up, leaning into the piano")
    P.put(chord_pad(["A2", "E3", "B3", "C4"], S(e + 10 - a), r, att=1.6, rel=0.8, warm=700), a)
    P.gain_curve([(a, 0.0), (t["survived"] - 10, 0.8), (e, 0.7), (e + 24, 0.0)])
    return [P]


def piano_score():
    """(frame, bass notes, chord notes) + melody [(frame, note)] - all original"""
    t = TM
    ve, cl = t["voiceEnd"], t["CLICK"]
    first = at_word("first", t["rhyme"] + 34)
    andw = at_word("and#7", t["coast2"] + 8)
    second = at_word("second#2", andw + 38)
    tsu = at_word("tsutomu", t["name"] + 28)
    yam = at_word("yamaguchi", tsu + 13)
    sc = [
        (t["rhyme"], ["A1", "E2"], ["C3", "E3", "A3"]),
        (first - 12, ["F1", "C2"], ["A2", "C3", "F3"]),
        (andw, ["E1", "C2"], ["G2", "C3", "E3"]),
        (second, ["G1", "D2"], ["G2", "C3", "D3"]),
        (second + 14, ["G1", "D2"], ["G2", "B2", "D3"]),
        (t["name"] + 4, ["A1", "E2"], ["C3", "E3", "A3"]),
        (tsu, ["F1", "C2"], ["A2", "C3", "F3"]),
        (yam, ["G1", "D2"], ["G2", "C3", "D3"]),
        (cl, ["C1", "C2", "G2"], ["E3", "G3", "D4", "E4"]),
    ]
    mel = [(t["rhyme"] + 4, "E5"), (t["press2"] + 2, "D5"), (t["press2"] + 16, "C5"), (first - 12, "A4"), (first + 12, "C5"),
           (andw, "G4"), (andw + 18, "E5"), (andw + 30, "D5"), (second, "D5"), (second + 14, "B4"),
           (t["name"] + 4, "C5"), (tsu, "A4"), (yam, "B4"), (cl, "C5"), (cl + 1, "G5"),
           (t["CARD0"] + 10, "E6"), (t["CARD1"] + 12, "D6"), (t["CARD1"] + 28, "C6"), (t["CARD1"] + 52, "G5")]
    return sc, mel


def at_word(a, default):
    try:
        return BT.at(a)
    except (KeyError, ValueError):
        return int(default)


def piano_part():
    r = rng(7)
    t = TM
    sc, mel = piano_score()
    a = sc[0][0] - 2
    ve = t["voiceEnd"]
    P = Part("piano", a, TOTAL, -21, tail=0.0, desc="'one forgotten stamp': a soft original piano in A minor -> C (Am F C/E Gsus-G | Am F Gsus | C(add9) on the "
                                                    "padlock), high notes over the two photo prints, ringing out to the end", verb=0.42)
    for i, (f, bass, ch) in enumerate(sc):
        f1 = sc[i + 1][0] if i + 1 < len(sc) else TOTAL + 60
        hold = S(f1 - f) + 0.08
        last = i == len(sc) - 1
        for j, x in enumerate(bass):
            P.put(piano(hz(x), hold, r, 0.4 if not last else 0.48), f + (j * 1.2 if last else 0), p=-0.35)
        for j, x in enumerate(ch):
            roll = (j + 1) * (2.2 if last else 1.6)
            P.put(piano(hz(x), hold, r, 0.28 + 0.02 * j), f + roll, p=-0.1 + 0.12 * j)
    for i, (f, x) in enumerate(mel):
        f1 = mel[i + 1][0] if i + 1 < len(mel) else TOTAL + 60
        P.put(piano(hz(x), max(0.3, S(f1 - f) + 0.15), r, 0.38 if nm(x) < 77 else 0.3), f, p=0.25)
    P.gain_curve([(a, 0.7), (t["press2"] + 10, 1.0), (ve, 1.0), (ve + 20, 1.3), (TOTAL, 1.3)])
    U = Part("piano_bed", t["rhyme"] + 10, TOTAL, -32, desc="a very soft string bed under the piano (Am F C G Am F G C)")
    seq = [(s[0], [n for n in s[2]]) for s in sc]
    seq = [(f, [x[:-1] + str(int(x[-1]) + 1) for x in notes]) for f, notes in seq]
    chords_into(U, seq, TOTAL + 30, r, att=2.0, rel=1.5, warm=1000)
    U.gain_curve([(t["rhyme"] + 10, 0.0), (t["coast2"], 0.8), (t["CLICK"], 1.0), (TOTAL, 0.85)])
    return [P, U]


PARTS = [morning, alive, journey, survived, piano_part]


def source_hash():
    h = hashlib.sha1()
    for f in ("music_yama.py", "sfx_yama.py", "dsp.py", "beats_yama.py"):
        h.update(open(os.path.join(HERE, f), "rb").read())
    h.update(open(beats_yama.CACHE, "rb").read())
    return h.hexdigest()[:12]


def render(v_ref, log=print):
    """all parts, each levelled to its LU vs the voice (integrated, or max momentary for swells), one shared hall
    reverb -> (stereo, parts)"""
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
    import mix_yama
    v = st(mix_yama.voice_for_mix())
    m, parts = render(integrated(v), print)
    os.makedirs(AUD, exist_ok=True)
    write_wav(os.path.join(AUD, "music.wav"), m)
    for p in parts:
        print(f"{p.name:<16} {p.f0:5d}-{p.f1:<5d} {p.level:+5.0f} LU ({p.mode})  {p.desc}")
    print(f"wrote {os.path.join(AUD, 'music.wav')} (before ducking)")


if __name__ == "__main__":
    main()
