# Video 04 "Struck Seven Times" sound kit: generators for sfx_lightning.py. Builds on the earlier kits (sfx_mona_gen /
# sfx_onoda_gen / sfx_yama_gen are imported read-only as libraries). Owner's rule (DECISIONS.md "Звуки — всерьёз"): the KEY
# sounds are REAL RECORDINGS - here ElevenLabs Sound Effects v3 clips generated for this video (assets/sfx/elevenlabs/gh04_*.mp3:
# close strike, nearby strike, distant thunder, heavy forest rain, rain on a truck roof, old pickup, black bear, water poured,
# pebbles off a cliff, crawling on gravel, fishing reel + splash, transformer buzz + pop, burning hair) + Kenney CC0 (footsteps,
# doors, cloth, wood, metal) + the earlier ElevenLabs loops (people murmur, cicadas, light rain). Synthesis only for beds
# (wind, birds, room tones, water lap) and small details (spark crackle, smoke / steam hiss, slosh, the sharp snap on top of a
# close strike).
# Convention: a generator returns (signal, anchor_seconds) - the anchor is the sync moment inside the signal.
import numpy as np
from scipy import signal
from dsp import SR, TAU, ns, tt, lp, hp, bp, peq, shelf, colored, smooth_noise, fades, shape, phase, pan, st, widen, place
import sfx_mona_gen as M
import sfx_onoda_gen as O
import sfx_yama_gen as Y
from sfx_mona_gen import real, rec, lay, peak_at, rcloth, rstep, rdoor_open, rdoor_close, addm, put1, texture, grain, ring, stereo_noise

GH = "gh04_"


# ================================================================ recordings: crop / flatten / loop
def R(name, rate=1.0):
    """a gh04_* recording (stereo, peak 1); None if the file is missing"""
    return rec(GH + name, rate)


def crop(x, t0, t1, fin=0.004, fout=0.03):
    """stereo crop [t0, t1) s with fades"""
    a, b = ns(t0), ns(t1)
    return fades(x[:, a:b].copy(), fin, fout)


def flat(x, win=0.8, depth=1.0):
    """level-flatten a recording (divide by its slow envelope, keep its median level): turns a pass-by / swelling clip into a
    steady loopable bed; depth 0..1"""
    m = np.sqrt(np.convolve(x.mean(0) ** 2, np.ones(ns(win)) / ns(win), mode="same")) + 1e-9
    med = np.median(m)
    g = (med / m) ** depth
    g = np.clip(g, 0.1, 8.0)
    return x * g[None, :]


def onset(name, rate=1.0, rel=0.12, within=4.0):
    """seconds of the first sharp rise of a recording (the crack of a strike)"""
    x = R(name, rate)
    m = x.mean(0)[:ns(within)]
    env = np.sqrt(np.convolve(m ** 2, np.ones(ns(0.005)) / ns(0.005), mode="same"))
    i = int(np.argmax(env > rel * env.max()))
    return max(0.0, i / SR - 0.004)


def loop_stereo(name, n, offs=(0.0, 9.3), rate=1.0, xfade=1.0, spread=0.8, win=None):
    """n samples of a recorded loop, 2+ decorrelated offsets spread across the stereo field (None if missing)"""
    y = Y.rec_loop(GH + name, n, None, offs, spread, rate, xfade)
    if y is None:
        return None
    return flat(y, win) if win else y


def tone_curve(n, t0, pts, fps=30.0):
    """per-sample gain from [(frame, gain)] keys (absolute frames), buffer starting at t0 s"""
    pts = sorted(pts, key=lambda p: p[0])
    return np.interp((t0 + np.arange(n) / SR) * fps, [p[0] for p in pts], [p[1] for p in pts])


# ================================================================ rain (recordings), wind, thunder
def rain(kind, n, r, offs=(0.0, 9.3, 17.7)):
    """rain beds from the recordings. out = heavy forest downpour; far = the same heard across a valley; window = rain on glass,
    heard indoors (muffled, thin, drips); cab = on a truck roof, inside; light = the older light rain on leaves"""
    if kind == "cab":
        y = loop_stereo("rain_truck_roof", n, (0.0, 11.1), xfade=1.2, spread=0.5, win=1.5)
        return y if y is not None else lp(stereo_noise(n, r, 0.4, 0.3), 3500, 1) * 0.3
    if kind == "light":
        return O.amb_loop("rain_leaves", n, r, 1.2, 9.0)
    y = loop_stereo("rain_heavy_forest", n, offs, xfade=1.2, spread=0.9, win=2.0)
    if y is None:
        y = O.rain_leaves(n, r, np.full(n, 1.0))
        y = st(y) if y.ndim == 1 else y
    if kind == "far":
        return shelf(lp(y, 3800, 2), 600, 3, "low") * 0.8
    if kind == "window":
        w = hp(lp(y, 2400, 2), 160, 2) * 0.7
        d = texture(n, r, 5.0, [ring(r, 0.03, [r.uniform(1800, 3200)], 0.004, 0.5) for _ in range(5)], sigma=0.6) * 0.12
        return w + widen(d, r, 7, 0.8) + st(lp(colored(n, r, 1.5), 140, 2) * 0.05)
    return y


def wind(n, r, w):
    """wind through trees (stereo) + a low breath; w per-sample 0..1.2"""
    w = np.broadcast_to(np.asarray(w, float), (n,))
    y = O.wind_trees(n, r, np.clip(w, 0, 1.2))
    low = lp(colored(n, r, 1.6), 260, 2) * (w ** 1.6) * (0.5 + 0.5 * smooth_noise(n, r, 0.18))
    return y + widen(low * 0.4, r, 11, 0.6)


def thunder_roll(r, off=3.0, dur=7.0, rate=1.0, lpf=900.0, rise=0.8, level=1.0):
    """a rolling distant thunder cut from the recording (anchor = its swell start); stereo"""
    x = R("thunder_distant", rate)
    if x is None:
        return Y.far_rumble(r, dur), 0.0
    y = crop(x, off, off + dur, rise, min(2.5, dur * 0.5))
    if lpf:
        y = lp(y, lpf, 2)
    return y * level, 0.0


# ================================================================ lightning
def crack(r, g=1.0, dur=0.7):
    """the sharp electric snap on top of a close strike (synth detail): a hard noise click, a ringing body, sizzling ticks,
    a thump; stereo, anchor 0"""
    n = ns(dur)
    t = np.arange(n) / SR
    click = hp(r.standard_normal(n), 1800, 2) * np.exp(-t / 0.008)
    body = bp(r.standard_normal(n), 400, 3500, 1) * np.exp(-t / 0.035) * 0.55
    ticks = texture(n, r, 220 * np.exp(-t / 0.18), [ring(r, 0.012, [r.uniform(2500, 9000)], r.uniform(0.0006, 0.0016), 0.9) for _ in range(6)], sigma=0.6) * 0.35
    thump = np.sin(TAU * 75 * t) * np.exp(-t / 0.07) * 0.45
    y = (click + body + ticks) * np.clip(t / 0.0006, 0, 1) + thump
    y = y / (np.abs(y).max() + 1e-9)
    return fades(widen(y, r, 8, 0.9) * g, 0.0, 0.2)


_STRIKE_ONSET = {}


def strike(r, kind="close", rate=1.0, dur=6.0, lpf=None, crack_g=0.6, tail_g=1.0, layer=0.0, low=0.0, delay=0.0):
    """a lightning strike from the recordings, aligned on its crack. kind: close (the 12 s close strike: crack, boom, rumble) /
    mid (the nearby strike: the crack is a little later, the rumble longer); layer = a second recording underneath
    (the other kind, pitched) for variety; crack_g = the synthetic snap on top; low = extra sub weight; delay = s of silence
    before the crack (a far flash: light first, sound later). Returns (stereo, anchor = the crack)."""
    name = "strike_close" if kind == "close" else "strike_mid"
    x = R(name, rate)
    if x is None:
        z = Y.far_rumble(r, dur)
        return z, 0.0
    key = (name, round(rate, 3))
    if key not in _STRIKE_ONSET:
        _STRIKE_ONSET[key] = onset(name, rate)
    a = _STRIKE_ONSET[key]
    k = ns(a + dur)
    y = fades(x[:, : min(k, x.shape[1])].copy(), 0.0, min(2.2, dur * 0.45))
    # the tail (after 0.5 s) can be tamed, the crack and boom kept
    if tail_g != 1.0:
        g = np.ones(y.shape[1])
        i0 = ns(a + 0.5)
        g[i0:] = np.interp(np.arange(len(g) - i0), [0, ns(1.5)], [1.0, tail_g])
        y = y * g[None, :]
    if layer > 0:
        other = "strike_mid" if kind == "close" else "strike_close"
        x2 = R(other, rate * 0.94)
        if x2 is not None:
            k2 = (other, round(rate * 0.94, 3))
            if k2 not in _STRIKE_ONSET:
                _STRIKE_ONSET[k2] = onset(other, rate * 0.94)
            a2 = _STRIKE_ONSET[k2]
            seg2 = x2[:, ns(a2): ns(a2) + ns(dur)]
            z = np.zeros_like(y)
            m = min(seg2.shape[1], y.shape[1] - ns(a))
            z[:, ns(a): ns(a) + m] = seg2[:, :m]
            y = y + layer * fades(z, 0.0, 0.5)
    if lpf:
        y = lp(y, lpf, 2)
    if low > 0:
        n = y.shape[1]
        t = np.arange(n) / SR
        sub = np.sin(phase(52 - 16 * np.clip((t - a) / 1.4, 0, 1))) * np.exp(-np.maximum(t - a, 0) / 0.9) * (t > a - 0.002)
        y = y + low * st(sub * 0.6)
    if crack_g > 0 and not lpf:
        c = crack(r, crack_g)
        yy = np.zeros_like(y)
        i = ns(a)
        m = min(c.shape[1], yy.shape[1] - i)
        yy[:, i: i + m] = c[:, :m]
        y = y + yy
    if delay > 0:
        y = np.concatenate([np.zeros((2, ns(delay))), y], axis=1)
        a += delay
    return y, a


def far_strike(r, delay=1.0, dur=8.0, rate=1.0, lpf=2600.0, level=0.8):
    """a bolt a few km away: the flash is seen first, the crack comes `delay` s later, softened, then a long roll"""
    y, a = strike(r, "mid", rate, dur, lpf=lpf, crack_g=0.0, low=0.15)
    return y * level, a


def zap(r, dur=0.5, g=1.0, bright=1.0):
    """a short electric arc: buzzy snap, sizzle, a faint ring of mains hum (spark through a window / a wire / a lamp)"""
    n = ns(dur)
    t = np.arange(n) / SR
    env = np.exp(-t / (dur * 0.35)) * np.clip(t / 0.001, 0, 1)
    buzz = np.sin(TAU * 120 * t) * 0.25 + np.sin(TAU * 360 * t) * 0.12
    nz = hp(r.standard_normal(n), 900, 2) * (0.6 + 0.4 * np.sign(np.sin(TAU * 240 * t)))
    snap = hp(r.standard_normal(n), 2500, 2) * np.exp(-t / 0.006) * 1.2
    tk = texture(n, r, 180 * np.exp(-t / (dur * 0.4)), [ring(r, 0.008, [r.uniform(3000, 9000) * bright], 0.0007, 0.9) for _ in range(5)], sigma=0.6) * 0.35
    y = (nz * 0.5 * bright + buzz) * env + snap + tk
    return fades(widen(y / (np.abs(y).max() + 1e-9) * g, r, 7, 0.8), 0.0, 0.1), 0.0


def sparks(r, dur=1.6, g=1.0, dens=60.0):
    """showering sparks: fine electric crackle decaying (stereo, anchor 0)"""
    n = ns(dur)
    t = np.arange(n) / SR
    e = np.exp(-t / (dur * 0.38))
    tk = texture(n, r, dens * e + 2, [ring(r, 0.01, [r.uniform(2500, 9500)], r.uniform(0.0005, 0.0015), 0.9) for _ in range(8)], sigma=0.7) * 0.5
    hiss = bp(colored(n, r, 0.3), 3000, 9000, 1) * e ** 1.5 * 0.12
    return fades(widen(tk + hiss, r, 8, 0.9) * g, 0.0, 0.2), 0.0


def smoke(r, dur=2.0, g=1.0, tone=3600.0):
    """smouldering smoke / a faint steady hiss with the odd tick (a hat or a boot smoking); stereo"""
    n = ns(dur)
    t = np.arange(n) / SR
    e = np.clip(t / 0.25, 0, 1) * np.clip((dur - t) / (dur * 0.5), 0, 1) ** 1.3
    h = bp(colored(n, r, 0.25), 1400, tone * 1.6, 1) * (0.6 + 0.4 * smooth_noise(n, r, 2.5)) * 0.18
    tk = texture(n, r, 14 * e, [ring(r, 0.006, [r.uniform(2500, 6500)], 0.0007, 0.8) for _ in range(4)], sigma=0.6) * 0.12
    return fades(widen((h + tk) * e * g, r, 10, 0.8), 0.02, 0.3), 0.0


def steam(r, dur=1.4, g=1.0):
    """a puff of steam: a hissing whoosh that jumps up and eases off (water on something hot); stereo, anchor 0"""
    n = ns(dur)
    t = np.arange(n) / SR
    e = np.clip(t / 0.03, 0, 1) * np.exp(-t / (dur * 0.33))
    h = bp(colored(n, r, 0.1), 2200, 9500, 1) * (0.7 + 0.3 * smooth_noise(n, r, 5.0))
    body = bp(colored(n, r, 0.6), 500, 2600, 1) * np.exp(-t / (dur * 0.2)) * 0.35
    return fades(widen((h * 0.4 + body) * e * g, r, 10, 0.9), 0.002, 0.25), 0.0


def slosh(r, g=1.0, dur=0.55):
    """water slopping inside a metal can: a few bubbly, hollow slaps (synth detail under a real pour)"""
    n = ns(dur)
    t = np.arange(n) / SR
    y = np.zeros(n)
    for k in range(4):
        f0 = r.uniform(280, 520)
        d = ns(0.11)
        tk = np.arange(d) / SR
        b = np.sin(phase(f0 * (1 + 1.6 * tk * 8) )) * np.exp(-tk / 0.03) * np.clip(tk / 0.002, 0, 1)
        b += bp(r.standard_normal(d), 800, 3500, 1) * np.exp(-tk / 0.015) * 0.5
        put1(y, b * r.uniform(0.5, 1.0) * np.exp(-k * 0.35), 0.05 + k * r.uniform(0.07, 0.11))
    return fades(widen(y * g, r, 8, 0.7), 0.0, 0.12), 0.0


def towel_slap(r, g=1.0):
    """a wet towel slapped on a head: a soft meaty slap + wet cloth (recordings: impactSoft_heavy + cloth)"""
    i = int(r.integers(0, 5))
    a = real(f"impactSoft_heavy_{i:03d}", r.uniform(0.95, 1.1))
    c = real(f"cloth{int(r.integers(1, 5))}", 1.0)
    y = lay((a, 1.0, 0.0), (c, 0.5, 0.0), (lp(r.standard_normal(ns(0.12)), 2200, 1) * np.exp(-tt(0.12) / 0.03) * 0.25, 1.0, 0.012))
    return fades(widen(y * g, r, 6, 0.5), 0.0, 0.06), 0.0


# ================================================================ footsteps, doors, bodies
def gravel_step(r, w=1.0, run=False):
    """a footstep on gravel / dirt road: a recorded concrete step + a heel + crunching grit (synth) on top"""
    y = rstep(r, "stone", "boot", w)
    n = len(y)
    d = ns(0.16)
    grit = texture(d, r, 900 * np.exp(-np.arange(d) / SR / 0.06), [grain(r, 0.01, 1500, 6500, 0.002) for _ in range(6)], sigma=0.7) * 0.22
    z = np.zeros(max(n, d))
    z[:n] += y
    z[:d] += grit * w
    return fades(z, 0.0003, 0.05)


def grass_step(r, w=1.0, run=False):
    y = rstep(r, "grass", "boot", w)
    if run:
        y = hp(y, 90, 1)
    return y


def wood_step(r, w=1.0, run=False):
    y = rstep(r, "wood", "boot", w)
    if run:
        y = peq(y, 200, 2, 1.0)
    return y


def creak(r, g=1.0, dur=0.5, which=None):
    n = 1 + int(r.integers(1, 4)) if which is None else which
    y = real(f"creak{n}", r.uniform(0.9, 1.1))
    return fades(M.chair_creak(r, g) if y is None else y * g, 0.002, 0.05)


def can_set(r, g=1.0):
    """a metal can set down on a truck seat: a dull tin thump + a sloshing"""
    a = real(f"impactTin_medium_{int(r.integers(0, 5)):03d}", r.uniform(0.9, 1.0))
    b = real(f"impactSoft_medium_{int(r.integers(0, 3)):03d}" if False else f"impactMetal_light_{int(r.integers(0, 5)):03d}", 0.8)
    y = lay((a, 0.8, 0.0), (b, 0.3, 0.004))
    return fades(y * g, 0.0005, 0.08), 0.0


def head_thump(r, g=1.0):
    """a head dropping on a steering wheel: a dull wood-and-plastic knock"""
    a = real(f"impactWood_medium_{int(r.integers(0, 5)):03d}", 0.8)
    b = real(f"impactSoft_heavy_{int(r.integers(0, 5)):03d}", 0.9)
    y = lay((a, 0.6, 0.0), (b, 0.8, 0.0))
    return fades(y * g, 0.0005, 0.1), 0.0


def tyres_gravel(n, r, k=1.0):
    """a truck rolling slowly over gravel: low tyre crunch + pebbles popping out under the tread; stereo"""
    t = np.arange(n) / SR
    cr = texture(n, r, 160 * k, [grain(r, 0.012, 900, 5200, 0.003) for _ in range(6)], sigma=0.8) * 0.35
    rumble = lp(colored(n, r, 1.5), 240, 2) * 0.25 * (0.6 + 0.4 * smooth_noise(n, r, 1.2))
    return widen(cr + rumble, r, 9, 0.9) * k


# ================================================================ engine (recording)
def engine(kind, n, r, rate=1.0):
    """the old pickup: idle (the quiet start of the clip) / drive (the loud passing part), level-flattened and looped; stereo"""
    x = R("truck_engine", rate)
    if x is None:
        t = np.arange(n) / SR
        y = lp(colored(n, r, 1.0), 220, 2) * (1 + 0.3 * np.sin(TAU * 24 * t))
        return st(y * 0.4)
    seg = crop(x, 1.4, 4.9, 0.1, 0.1) if kind == "idle" else crop(x, 7.8, 15.5, 0.1, 0.1)
    seg = flat(seg, 0.5, 0.9)
    L = seg.shape[1]
    xf = ns(0.9)
    out = np.zeros((2, n + L))
    pos = 0
    up = np.sin(np.linspace(0, np.pi / 2, xf)) ** 2
    s0 = int(r.integers(0, L))
    seg = np.concatenate([seg[:, s0:], seg[:, :s0]], axis=1)
    while pos < n:
        s = seg.copy()
        if pos > 0:
            s[:, :xf] *= up
            out[:, pos: pos + xf] *= up[::-1]
        out[:, pos: pos + L] += s
        pos += L - xf
    return out[:, :n]


# ================================================================ living beds (synth) + recordings
def songbirds(n, r, density=0.5, far=1.0):
    """a few distant songbirds (synth)"""
    return O.far_birds(n, r, density, "day", far)


def insects(n, r, k=1.0):
    """cicadas / summer insects: the ElevenLabs cicada loop (real), thinned and slowed a little for Virginia"""
    y = loop_stereo("../" + "elevenlabs/cicadas_japan_summer_loop", n) if False else None
    c = Y.rec_loop("cicadas_japan_summer_loop", n, r, (0.0, 4.4), 0.8, 0.95, 0.8)
    if c is None:
        c = O.crickets(n, r, 3)
        c = st(c) if c.ndim == 1 else c
    return lp(c, 7000, 1) * k


def pond_lap(n, r, k=1.0):
    """small waves lapping a pond edge + a faint trickle (synth); stereo"""
    return Y.river_lap(n, r, 0.5 * k)


def room_tone(n, r, dark=500.0):
    return st(Y.room_tone(n, r, dark))


def museum_hum(n, r):
    """a quiet museum case room: air handling hum, a faint mains buzz of the case light, tiny ticks (synth)"""
    t = np.arange(n) / SR
    air = lp(stereo_noise(n, r, 1.3, 0.5), 520, 2) * 0.35 * (0.8 + 0.2 * smooth_noise(n, r, 0.15))[None, :]
    hum = st(np.sin(TAU * 50 * t) * 0.07 + np.sin(TAU * 100 * t) * 0.04 + np.sin(TAU * 150 * t) * 0.012)
    hiss = bp(stereo_noise(n, r, 0.3, 0.5), 2500, 7500, 1) * 0.015
    return air + hum + hiss


def transformer_hum(n, r, k=1.0):
    """the buzz of a pole transformer: the first seconds of the transformer recording, looped; + a mains hum under it"""
    x = R("transformer_pop")
    t = np.arange(n) / SR
    base = st((np.sin(TAU * 120 * t) * 0.5 + np.sin(TAU * 240 * t) * 0.25 + np.sin(TAU * 360 * t) * 0.1) * (0.8 + 0.2 * smooth_noise(n, r, 0.5)))
    if x is None:
        return base * 0.3 * k
    seg = flat(crop(x, 0.4, 4.6, 0.2, 0.2), 0.5, 0.8)
    L = seg.shape[1]
    xf = ns(0.5)
    out = np.zeros((2, n + L))
    pos = 0
    up = np.sin(np.linspace(0, np.pi / 2, xf)) ** 2
    while pos < n:
        s = seg.copy()
        if pos > 0:
            s[:, :xf] *= up
            out[:, pos: pos + xf] *= up[::-1]
        out[:, pos: pos + L] += s
        pos += L - xf
    return (out[:, :n] * 1.0 + base * 0.12) * k


def people_murmur(n, r, k=1.0):
    """a few people talking in a lot (the ElevenLabs crowd loop, band-limited, quiet), outdoors"""
    y = Y.rec_loop("museum_crowd_walla_loop", n, r, (0.0, 3.1, 6.2), 0.9, 1.05, 0.7)
    if y is None:
        return st(M.babble(n, r, 5, 1.4, 1.0, 0.0, 1.0)) * k
    return hp(lp(y, 3400, 2), 160, 2) * k


def hair_fire(n, r, k=1.0):
    """singed hair burning: the recording's crackle, looped (stereo), + a faint flame flutter"""
    x = R("hair_burn_towel")
    t = np.arange(n) / SR
    fl = bp(colored(n, r, 0.8), 300, 2200, 1) * (0.5 + 0.5 * smooth_noise(n, r, 7.0)) * 0.02
    ck = texture(n, r, 30 + 60 * smooth_noise(n, r, 1.5) ** 2, [ring(r, 0.006, [r.uniform(2200, 7500)], 0.0008, 0.9) for _ in range(6)], sigma=0.7) * 0.15
    y = widen(fl + ck, r, 7, 0.9)
    if x is not None:
        seg = crop(x, 0.3, 4.4, 0.05, 0.05)
        L = seg.shape[1]
        xf = ns(0.3)
        out = np.zeros((2, n + L))
        pos = 0
        up = np.sin(np.linspace(0, np.pi / 2, xf)) ** 2
        while pos < n:
            s = seg.copy()
            if pos > 0:
                s[:, :xf] *= up
                out[:, pos: pos + xf] *= up[::-1]
            out[:, pos: pos + L] += s
            pos += L - xf
        y = y + out[:, :n] * 0.9
    return y * k
