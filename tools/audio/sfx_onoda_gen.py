# Procedural sound for Glitch History video 01 "Onoda" (own numpy / scipy synthesis: no samples, no recordings).
# Structure follows the Generations kit (<ROOT>/Generations/tools/audio/sfx_gen.py, sfx01_gen.py, sfx02_gen.py: copied
# ideas, rewritten here): event textures (Poisson grains convolved with small kernel banks), beds driven by per-sample
# curves, formant voices for the wordless calls.
#   beds    high-altitude air, far ocean, canopy rush, jungle morning / day / dusk / night, night surf, kerosene lamp
#           hiss, campfire (roar + crackles + pops + sap hiss), rain on leaves + drips, rain hiss on the fire, wind in
#           the trees, time-lapse air, open night air
#   events  leaf slaps / brushes, deep pupil whoosh + dark tone, sand shifts, cloth rustles / snaps, hand on the
#           shoulder, flame swell + flare, far prop plane, falling papers, paper catch / handle / flick / burn / unfold,
#           newspaper tumble + ignite, megaphone calls with valley echoes, far search parties, footsteps on leaves,
#           log creak + gear rattle, flashlight clicks + bulb hum, backpack set-down, sitting on leaves, rifle butt /
#           rifle laid on the ground, digital ticks / glitch bursts / glitch lock, decrypt chatter, padlock click, low
#           hit, photo card slide, leaf-shutter + soft flash
# Every function returns mono (n,) or stereo (2, n) at dsp.SR.
import numpy as np
from scipy import signal
from dsp import (SR, TAU, ns, tt, lp, hp, bp, peq, shelf, reson, colored, smooth_noise, fades, shape, phase, modal, pan, st,
                 widen, place)


# ================================================================ helpers
def per_sample(n, vals, t0=0.0, fps=30.0):
    """per-frame values (frame k at k / fps s, absolute) -> per-sample curve for a buffer starting at t0 s"""
    vals = np.asarray(vals, float)
    return np.interp(t0 + np.arange(n) / SR, np.arange(len(vals)) / fps, vals)


def pan_t(x, p):
    """constant-power pan of mono x with a per-sample pan curve p (-1..1); stereo in -> balance"""
    th = (np.clip(p, -1, 1) + 1) * np.pi / 4
    if x.ndim == 1:
        return np.stack([x * np.cos(th), x * np.sin(th)]) * np.sqrt(2)
    return np.stack([x[0] * np.cos(th), x[1] * np.sin(th)]) * np.sqrt(2)


def addm(*xs):
    """sum of mono / stereo arrays of different lengths (zero-padded to the longest; stereo if any is stereo)"""
    xs = [np.asarray(x, float) for x in xs if not np.isscalar(x)]
    n = max(x.shape[-1] for x in xs)
    stereo = any(x.ndim == 2 for x in xs)
    out = np.zeros((2, n)) if stereo else np.zeros(n)
    for x in xs:
        if stereo:
            out[:, :x.shape[-1]] += st(x)
        else:
            out[:x.shape[-1]] += x
    return out


def put1(buf, x, t, gain=1.0):
    """add mono x into mono buf at time t (s)"""
    i = ns(t)
    a, b = max(0, i), min(len(buf), i + len(x))
    if b > a:
        buf[a:b] += gain * x[a - i: b - i]


def events(n, r, rate):
    p = np.broadcast_to(np.asarray(rate, float), (n,)) / SR
    return np.flatnonzero(r.random(n) < p)


def texture(n, r, rate, kernels, amp=None, sigma=0.5):
    """Poisson grains (rate = events / s, scalar or per-sample) -> sum of random kernels with lognormal amplitudes"""
    idx = events(n, r, rate)
    y = np.zeros(n)
    if len(idx) == 0:
        return y
    k = r.integers(0, len(kernels), len(idx))
    a = np.minimum(r.lognormal(0, sigma, len(idx)), np.exp(2.2 * sigma))     # no freak outliers
    if amp is not None:
        a = a * np.broadcast_to(np.asarray(amp, float), (n,))[idx]
    for j, ker in enumerate(kernels):
        sel = k == j
        if sel.any():
            imp = np.zeros(n)
            np.add.at(imp, idx[sel], a[sel])
            y += signal.oaconvolve(imp, ker)[:n]
    return y


def grain(r, dur, lo, hi, tau=None, att=0.0004, order=1):
    """band-passed noise grain with a fast attack and exponential decay"""
    t = tt(dur)
    e = np.exp(-t / (tau or dur / 4)) * np.clip(t / att, 0, 1)
    return bp(r.standard_normal(len(t)), lo, hi, order) * e


def ring(r, dur, freqs, tau, noise=0.0):
    """small resonant click: damped sines (+ a noise tick)"""
    t = tt(dur)
    y = sum(np.exp(-t / tau) * np.sin(TAU * f * t + r.uniform(0, TAU)) for f in freqs)
    if noise:
        y = y + noise * r.standard_normal(len(t)) * np.exp(-t / (tau * 0.3))
    return y


def env_ad(n, att, dec, curve=2.0):
    t = np.arange(n) / SR
    return np.clip(t / max(att, 1e-4), 0, 1) ** curve * np.exp(-np.maximum(t - att, 0) / max(dec, 1e-4))


def hann_env(n, a=0.1, b=0.1):
    e = np.ones(n)
    ka, kb = min(n, ns(a)), min(n, ns(b))
    if ka:
        e[:ka] = 0.5 - 0.5 * np.cos(np.pi * np.arange(ka) / ka)
    if kb:
        e[n - kb:] *= 0.5 + 0.5 * np.cos(np.pi * np.arange(kb) / kb)
    return e


def stereo_noise(n, r, slope=1.0, corr=0.3):
    a, b, c = colored(n, r, slope), colored(n, r, slope), colored(n, r, slope)
    return np.stack([a * (1 - corr) + c * corr, b * (1 - corr) + c * corr])


def dist_filter(x, d, ref=1.0):
    """air + foliage absorption for a source at distance d m (static): gain ~ ref / d, highs roll off"""
    g = ref / max(d, ref * 0.3)
    fc = float(np.clip(14000 / (1 + d / 6.0), 900, 14000))
    return lp(x, fc, 1) * g


# ================================================================ shot 1: the glide, the canopy, the hush
def high_air(n, r, speed):
    """wind over the high glide: low buffet + airy band + a faint gliding whistle; level / brightness follow the camera
    speed curve (per-sample, m/s)"""
    s = np.clip(np.log10(np.maximum(speed, 1.0)) / 3.0, 0, 1)
    gust = 0.75 + 0.25 * smooth_noise(n, r, 0.6)
    out = np.zeros((2, n))
    for ch in range(2):
        low = lp(colored(n, r, 2.0), 260, 2) * (0.5 + 0.8 * s) * gust
        air = shape(colored(n, r, 0.8), lambda T, F: np.exp(-0.5 * (np.log2(np.maximum(F[:, None], 20) / (700 + 1800 * np.interp(T, np.arange(n) / SR, s))[None, :]) / 1.1) ** 2), 1024, 256)
        out[ch] = low + 0.9 * air * s ** 1.5 * gust
    wf = 950 * (1 + 0.15 * smooth_noise(n, r, 0.25)) * (0.8 + 0.4 * s)
    whistle = np.sin(phase(wf)) * 0.04 * s ** 2 * (0.5 + 0.5 * smooth_noise(n, r, 0.5))
    return out + pan(whistle, 0.2)


def ocean_far(n, r):
    """the morning sea far below: a soft broad wash with slow swells (no breaks)"""
    t = np.arange(n) / SR
    sw = 0.7 + 0.3 * np.sin(TAU * t / 7.3 + r.uniform(0, TAU)) * (0.6 + 0.4 * smooth_noise(n, r, 0.1))
    out = np.zeros((2, n))
    for ch in range(2):
        out[ch] = (lp(colored(n, r, 1.4), 1200, 2) + 0.15 * bp(colored(n, r, 0.4), 1500, 5000, 1)) * sw
    return out


def seabird(r, f0=2600.0):
    """one distant tern-like 'kee-arr' (far, soft)"""
    y = np.zeros(ns(0.9))
    tm = 0.0
    for k in range(int(r.integers(2, 4))):
        L = r.uniform(0.16, 0.26)
        tl = tt(L)
        f = f0 * r.uniform(0.92, 1.08) * (1 + 0.25 * np.sin(np.pi * tl / L)) * (1 - 0.2 * tl / L)
        c = (np.sin(phase(f)) + 0.35 * np.sin(2 * phase(f)) + 0.12 * np.sin(3 * phase(f))) * np.sin(np.pi * tl / L) ** 1.2
        c *= 1 + 0.3 * np.sin(TAU * 38 * tl)
        put1(y, c * r.uniform(0.6, 1.0), tm)
        tm += L + r.uniform(0.05, 0.12)
    return lp(hp(y, 900), 5000, 1)


def leaf_kernels(r, k=8, lo=1200, hi=8000):
    return [grain(r, r.uniform(0.006, 0.03), lo * r.uniform(0.7, 1.3), hi, tau=r.uniform(0.003, 0.012)) for _ in range(k)]


def leaves(n, r, rate, lo=1200, hi=8000, crunch=0.0):
    """leaf rustle texture (per-sample rate, events / s); crunch > 0 adds drier crackle"""
    y = texture(n, r, rate, leaf_kernels(r, 10, lo, hi), sigma=0.6)
    if crunch:
        y += crunch * texture(n, r, np.asarray(rate) * 0.6, [ring(r, 0.004, [r.uniform(2500, 6500)], 0.0008, 1.0) for _ in range(6)], sigma=0.7)
    return y


def canopy_rush(r, dur, slaps=()):
    """diving through the crowns: dense leaf rush swelling to the middle + whoosh body + close leaf slaps (t, pan)"""
    n = ns(dur)
    t = np.arange(n) / SR
    u = t / dur
    env = np.sin(np.pi * np.clip(u, 0, 1)) ** 1.3
    out = np.zeros((2, n))
    for ch in range(2):
        out[ch] = leaves(n, r, 120 + 1400 * env, 900, 9000, crunch=0.25) * (0.35 + env)
    body = shape(colored(n, r, 1.0), lambda T, F: np.exp(-0.5 * (np.log2(np.maximum(F[:, None], 20) / (1800 - 1300 * np.clip(T / dur, 0, 1))[None, :]) / 0.9) ** 2), 1024, 256)
    out += st(body * env * 0.8)
    for ts, p in slaps:
        place(out, pan(leaf_slap(r), p), ts)
    return fades(out, 0.08, 0.25)


def leaf_slap(r, size=1.0):
    """a broad leaf brushing past / across the lens: swish in, soft thwap, papery tail"""
    d = 0.32
    t = tt(d)
    sw = bp(colored(len(t), r, 0.8), 600, 5000, 1) * np.clip(t / 0.09, 0, 1) ** 2 * np.exp(-np.maximum(t - 0.09, 0) / 0.05)
    thw = lp(r.standard_normal(len(t)), 1400, 2) * np.exp(-np.maximum(t - 0.085, 0) / 0.018) * (t > 0.085)
    tail = bp(r.standard_normal(len(t)), 2000, 8000, 1) * np.exp(-np.maximum(t - 0.09, 0) / 0.08) * (t > 0.09) * 0.4
    return fades((sw * 0.8 + thw * 1.1 * size + tail), 0.002, 0.04)


def jungle_morning(n, r, birds=1.0):
    """the hush of the jungle floor in the morning: insect hum, a breath of air in the leaves, distant birds, drips"""
    t = np.arange(n) / SR
    out = np.zeros((2, n))
    hum = np.zeros(n)
    for k in range(4):
        fc = r.uniform(2800, 6500)
        am = 0.6 + 0.4 * np.sin(TAU * r.uniform(60, 140) * t)
        hum += reson(r.standard_normal(n), fc, 14) * am * (0.5 + 0.5 * smooth_noise(n, r, 0.15)) * 0.2
    out += widen(hum, r, 9, 0.9)
    out += lp(stereo_noise(n, r, 1.5, 0.2), 2500, 1) * 0.12 * (0.6 + 0.4 * smooth_noise(n, r, 0.2))[None, :]
    out += wind_trees(n, r, np.full(n, 0.22)) * 0.5
    out += far_birds(n, r, 0.3 * birds, kind="day") * 0.7
    out += drips(n, r, 0.8)
    return out


def far_birds(n, r, density, kind="day", far=1.0):
    """distant tropical birds: whistled phrases, coos, a pair of descending notes; stereo-placed, softened by distance"""
    out = np.zeros((2, n))
    tm = r.uniform(0.3, 2.0)
    dur = n / SR
    while tm < dur - 0.8:
        y = bird_call(r, kind)
        g = r.uniform(0.25, 1.0)
        place(out, pan(lp(y, 6000 / far, 1) * g, r.uniform(-0.9, 0.9)), tm)
        tm += r.exponential(1 / max(density, 1e-3)) + 0.5
    return out


def bird_call(r, kind="day"):
    if kind == "dove" or (kind == "day" and r.uniform() < 0.25):
        # coo-coo (low, soft)
        y = np.zeros(ns(1.4))
        tm = 0.0
        for k in range(int(r.integers(2, 4))):
            L = r.uniform(0.18, 0.32)
            tl = tt(L)
            f = r.uniform(420, 560) * (1 + 0.06 * np.sin(np.pi * tl / L))
            c = (np.sin(phase(f)) + 0.2 * np.sin(2 * phase(f))) * np.sin(np.pi * tl / L) ** 2
            put1(y, c, tm)
            tm += L + r.uniform(0.1, 0.2)
        return y
    if kind == "lone":
        # a lone dusk bird: two long falling whistles, the second lower
        y = np.zeros(ns(2.0))
        f0 = r.uniform(2100, 2600)
        tm = 0.0
        for k, (L, fa, fb) in enumerate([(0.55, 1.0, 0.82), (0.7, 0.86, 0.66)]):
            tl = tt(L)
            f = f0 * (fa + (fb - fa) * (tl / L) ** 0.8) * (1 + 0.004 * np.sin(TAU * 6 * tl))
            c = (np.sin(phase(f)) + 0.08 * np.sin(2 * phase(f))) * np.sin(np.pi * tl / L) ** 1.4
            put1(y, c * (1.0 if k == 0 else 0.8), tm)
            tm += L + 0.28
        return y
    if kind == "owl":
        y = np.zeros(ns(2.2))
        tm = 0.0
        for k, L in enumerate([0.32, 0.18, 0.5]):
            tl = tt(L)
            f = r.uniform(360, 400) * (1 - 0.05 * tl / L)
            c = np.sin(phase(f)) * np.sin(np.pi * tl / L) ** 1.5 + 0.08 * bp(r.standard_normal(len(tl)), 300, 900, 1) * np.sin(np.pi * tl / L)
            put1(y, c, tm)
            tm += L + (0.35 if k == 0 else 0.12)
        return y
    # whistled warble
    y = np.zeros(ns(1.6))
    tm = 0.0
    f0 = r.uniform(1800, 3600)
    for k in range(int(r.integers(3, 7))):
        L = r.uniform(0.05, 0.16)
        tl = tt(L)
        f = f0 * r.uniform(0.85, 1.2) * (1 + r.uniform(-0.25, 0.25) * tl / L)
        c = (np.sin(phase(f)) + 0.1 * np.sin(2 * phase(f))) * np.sin(np.pi * tl / L) ** 1.5
        put1(y, c * r.uniform(0.5, 1.0), tm)
        tm += L + r.uniform(0.02, 0.09)
        if tm > 1.4:
            break
    return y


def drips(n, r, rate, amp=None):
    """water drips from leaves (mono-ish, placed in stereo)"""
    ks = []
    for _ in range(6):
        d = 0.06
        t = tt(d)
        f = r.uniform(900, 2400) * (1 + 0.6 * np.exp(-t / 0.008))
        ks.append(addm(np.sin(phase(f)) * np.exp(-t / r.uniform(0.008, 0.02)) * 0.6, grain(r, 0.01, 1500, 7000, 0.002) * 0.3))
    a = texture(n, r, rate, ks, amp, 0.5)
    b = texture(n, r, rate, ks, amp, 0.5)
    return np.stack([a, b]) * 0.5


def pupil_whoosh(r, dur, tone_from=None):
    """'In 1944': a deep whoosh sucking into the pupil (band sweeping down, crescendo into the cut), sub swell"""
    n = ns(dur)
    t = np.arange(n) / SR
    u = np.clip(t / dur, 0, 1)
    env = u ** 2.4 * (1 - np.clip((t - (dur - 0.05)) / 0.05, 0, 1))
    fc = lambda T: 1100 * (90 / 1100) ** np.clip(T / dur, 0, 1)
    nz = colored(n, r, 1.2)
    body = shape(nz, lambda T, F: np.exp(-0.5 * (np.log2(np.maximum(F[:, None], 20) / fc(T)[None, :]) / 0.8) ** 2), 2048, 512)
    sub = np.sin(phase(62 * (38 / 62) ** u)) * u ** 1.8
    air = bp(colored(n, r, 0.5), 2500, 9000, 1) * u ** 3 * 0.12
    y = body * env * 1.2 + sub * 0.9 * env ** 0.7 + air * env
    return widen(fades(y, 0.05, 0.03), r, 13, 0.7)


def dark_tone(r, dur, f=41.2):
    """the near-silence inside the eye: a low sine + octave, a whisper of air, slow swell and fade"""
    n = ns(dur)
    t = np.arange(n) / SR
    e = np.clip(t / 0.25, 0, 1) * np.clip((dur - t) / (dur * 0.55), 0, 1) ** 1.5
    y = (np.sin(TAU * f * t) + 0.35 * np.sin(TAU * 2 * f * t + 0.5) + 0.08 * np.sin(TAU * 3 * f * t)) * e
    y += lp(colored(n, r, 1.5), 300, 2) * 0.12 * e
    return st(y)


# ================================================================ shot 2: the night beach
def surf_beach(n, r, period=7.0):
    """night surf on a calm beach: swell, a soft break, foam fizz washing up, the sand hiss of the backwash"""
    t = np.arange(n) / SR
    brk = np.zeros(n)
    wash = np.zeros(n)
    tm = r.uniform(-3.0, 0.5)
    while tm < n / SR:
        u = t - tm
        a = r.uniform(0.6, 1.0)
        brk += a * np.where(u > 0, np.clip(u / 0.35, 0, 1) ** 2 * np.exp(-np.maximum(u - 0.35, 0) / 0.6), 0)
        wash += a * np.where(u > 0.3, (1 - np.exp(-(u - 0.3) / 0.8)) * np.exp(-np.maximum(u - 1.3, 0) / 2.2), 0)
        tm += period * r.uniform(0.75, 1.25)
    out = np.zeros((2, n))
    for ch in range(2):
        body = lp(colored(n, r, 1.6), 500, 2) * (0.45 + 0.6 * brk)
        crash = bp(colored(n, r, 0.9), 250, 3500, 1) * brk * 0.8
        fizz = texture(n, r, 300 + 2500 * wash, [grain(r, 0.004, 2500, 9000, 0.0012) for _ in range(5)], sigma=0.5) * 0.06
        hiss = bp(colored(n, r, 0.3), 1800, 8000, 1) * wash * 0.18
        out[ch] = body + crash + fizz + hiss
    return out


def crickets(n, r, voices=4, lo=3800, hi=5600):
    """crickets / bush insects: chirp patterns on pure-ish carriers, each voice placed in stereo"""
    t = np.arange(n) / SR
    out = np.zeros((2, n))
    for v in range(voices):
        f = r.uniform(lo, hi)
        pulse = (np.sin(TAU * r.uniform(24, 36) * t + r.uniform(0, TAU)) > 0.15).astype(float)
        if r.uniform() < 0.5:
            chirp = (np.sin(TAU * r.uniform(1.2, 2.6) * t + r.uniform(0, TAU)) > r.uniform(0.2, 0.6)).astype(float)
        else:
            chirp = (np.sin(TAU * r.uniform(0.18, 0.4) * t + r.uniform(0, TAU)) > -0.3).astype(float)
        e = lp(pulse * chirp, 220, 1) * (0.6 + 0.4 * smooth_noise(n, r, 0.08))
        y = (np.sin(TAU * f * t) + 0.12 * np.sin(TAU * 2 * f * t)) * e * r.uniform(0.35, 1.0)
        out += pan(y, r.uniform(-0.9, 0.9))
    return out


def katydids(n, r, voices=2):
    """rasping night insects: bursts of 3-6 scrapes every ~1 s, high band"""
    out = np.zeros((2, n))
    for v in range(voices):
        y = np.zeros(n)
        tm = r.uniform(0, 1.0)
        per = r.uniform(0.7, 1.3)
        fc = r.uniform(6500, 9500)
        k = [grain(r, 0.018, fc * 0.8, fc * 1.25, 0.006, 0.002) for _ in range(3)]
        while tm < n / SR - 0.3:
            for j in range(int(r.integers(3, 7))):
                i = ns(tm + j * r.uniform(0.035, 0.05))
                kk = k[j % 3]
                if i + len(kk) < n:
                    y[i:i + len(kk)] += kk * r.uniform(0.6, 1.0)
            tm += per * r.uniform(0.85, 1.15)
        out += pan(y * r.uniform(0.4, 0.8), r.uniform(-0.8, 0.8))
    return out


def frog_call(r, kind):
    if kind == "tok":                 # tree frog: a few hollow 'tok's
        y = np.zeros(ns(0.8))
        f = r.uniform(900, 1600)
        for j in range(int(r.integers(2, 6))):
            d = 0.05
            tl = tt(d)
            c = (np.sin(TAU * f * tl) + 0.5 * np.sin(TAU * 2.02 * f * tl)) * np.exp(-tl / 0.012) * np.clip(tl / 0.002, 0, 1)
            put1(y, c, j * r.uniform(0.09, 0.14))
        return y
    if kind == "trill":               # toad trill: low pulsed tone 0.8-2 s
        L = r.uniform(0.8, 2.0)
        tl = tt(L)
        f = r.uniform(420, 620)
        pr = r.uniform(28, 45)
        am = np.clip(np.sin(TAU * pr * tl), 0, 1) ** 2
        c = (np.sin(TAU * f * tl) + 0.6 * np.sin(TAU * 2 * f * tl) + 0.3 * np.sin(TAU * 3 * f * tl)) * am
        return c * np.sin(np.pi * tl / L) ** 0.5
    if kind == "croak":               # deeper 'rrum'
        L = r.uniform(0.25, 0.45)
        tl = tt(L)
        f = r.uniform(150, 230) * (1 - 0.08 * tl / L)
        am = 0.5 + 0.5 * np.sin(TAU * r.uniform(18, 26) * tl)
        c = sum((0.7 ** k) * np.sin(k * phase(np.full(len(tl), f))) for k in range(1, 7)) * am
        return lp(c * np.sin(np.pi * tl / L) ** 0.8, 1500, 1)
    # chirpy 'kek-kek'
    y = np.zeros(ns(0.7))
    f = r.uniform(1800, 2600)
    for j in range(int(r.integers(3, 8))):
        d = 0.03
        tl = tt(d)
        c = np.sign(np.sin(TAU * f * tl)) * np.exp(-tl / 0.008) * 0.5
        put1(y, lp(c, 5000, 1), j * r.uniform(0.06, 0.08))
    return y


def frogs(n, r, density=1.2, kinds=("tok", "trill", "croak", "kek")):
    out = np.zeros((2, n))
    for kind in kinds:
        tm = r.uniform(0, 2.0)
        p = r.uniform(-0.9, 0.9)
        while tm < n / SR - 0.5:
            y = frog_call(r, kind)
            if r.uniform() < 0.3:
                p = r.uniform(-0.9, 0.9)
            place(out, pan(y * r.uniform(0.3, 1.0), p + r.uniform(-0.1, 0.1)), tm)
            tm += r.exponential(len(kinds) / density) + 0.25
    return out


def jungle_night(n, r, frog_density=1.0, owl_times=()):
    """the night jungle: crickets, katydids, frogs, insect haze, a few owl hoots, a breath of wind"""
    out = crickets(n, r, 5) * 0.5 + katydids(n, r, 2) * 0.22 + frogs(n, r, 1.3 * frog_density) * 0.3
    haze = np.zeros(n)
    t = np.arange(n) / SR
    for k in range(3):
        haze += reson(r.standard_normal(n), r.uniform(5000, 8000), 10) * (0.6 + 0.4 * np.sin(TAU * r.uniform(40, 90) * t)) * 0.05
    out += widen(haze, r, 11, 1.0)
    out += stereo_noise(n, r, 1.8, 0.2) * 0.03 * (0.6 + 0.4 * smooth_noise(n, r, 0.15))[None, :]
    for tm, p in owl_times:
        place(out, pan(lp(bird_call(r, "owl"), 1800, 1) * 0.35, p), tm)
    return out


def jungle_day(n, r):
    """bright day: cicada swells, more birds, insects, leaves stirring"""
    t = np.arange(n) / SR
    out = np.zeros((2, n))
    for k in range(2):
        car = bp(r.standard_normal(n), r.uniform(4200, 5200), r.uniform(6500, 7500), 2)
        puls = (0.5 + 0.5 * np.sin(TAU * r.uniform(180, 240) * t)) ** 3
        sw = np.clip(0.5 + 0.7 * smooth_noise(n, r, 0.12), 0, 1) ** 2
        out += pan(car * puls * sw * 0.12, r.uniform(-0.7, 0.7))
    out += far_birds(n, r, 0.8, "day") * 0.8
    out += stereo_noise(n, r, 1.4, 0.2) * 0.04
    return out


def jungle_dusk(n, r, lone_times=()):
    """dusk at the village path: almost still - a soft breeze, a few early insects, a lone bird"""
    t = np.arange(n) / SR
    out = stereo_noise(n, r, 1.7, 0.3) * 0.05 * (0.6 + 0.4 * smooth_noise(n, r, 0.1))[None, :]
    out += crickets(n, r, 2, 4200, 5000) * 0.18
    for tm, p in lone_times:
        place(out, pan(lp(bird_call(r, "lone"), 5000, 1) * 0.5, p), tm)
    return out


def lamp_hiss(n, r, flutter=1.0):
    """pressure kerosene lamp: steady broadband hiss, a low roar, a faint uneven flutter"""
    fl = 1 + 0.05 * flutter * smooth_noise(n, r, 9.0) + 0.03 * flutter * smooth_noise(n, r, 2.0)
    hiss = bp(colored(n, r, 0.2), 1400, 11000, 1) * fl
    roar = bp(colored(n, r, 1.0), 90, 500, 1) * 0.5 * fl
    return st(hiss * 0.45 + roar) + 0.15 * stereo_noise(n, r, 0.2, 0.6) * 0.1


def sand_shift(r, g=1.0, dur=0.28):
    """a boot shifting in dry sand: granular scrunch + soft low thud"""
    n = ns(dur)
    t = np.arange(n) / SR
    e = np.clip(t / 0.04, 0, 1) * np.exp(-np.maximum(t - 0.04, 0) / (dur * 0.35))
    sc = texture(n, r, 1800 * e + 50, [grain(r, 0.003, 500, 5000, 0.0008) for _ in range(5)], sigma=0.6) * e
    th = lp(r.standard_normal(n), 220, 2) * np.exp(-t / 0.03) * 1.5
    return fades((sc * 0.5 + th) * g, 0.002, 0.04)


def cloth(r, dur=0.4, g=1.0, bright=1.0, heavy=0.0):
    """cloth rustle: soft swish with fibre texture; heavy > 0 = thick coat"""
    n = ns(dur)
    t = np.arange(n) / SR
    e = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.2 * (0.7 + 0.3 * smooth_noise(n, r, 6.0))
    sw = bp(colored(n, r, 0.6), 500 - 250 * heavy, 4200 * bright, 1) * e
    fib = texture(n, r, 300 * e + 10, [grain(r, 0.006, 1500, 6000, 0.002) for _ in range(4)], sigma=0.5) * 0.25
    return fades((sw + fib) * g, 0.005, 0.03)


def cloth_snap(r, g=1.0):
    """the salute: sleeve swish up, then a crisp fabric snap at the brow (anchor = the snap)"""
    pre = 0.22
    n = ns(pre + 0.25)
    y = np.zeros(n)
    y[:ns(pre + 0.02)] += cloth(r, pre + 0.02, 0.5, 1.2)
    t = tt(0.25)
    snap = (bp(r.standard_normal(len(t)), 800, 6000, 2) * np.exp(-t / 0.008) * 1.4 + lp(r.standard_normal(len(t)), 600, 2) * np.exp(-t / 0.012) * 0.8)
    y[ns(pre):ns(pre) + len(t)] += snap[: n - ns(pre)]
    return fades(y * g, 0.004, 0.05), pre


def hand_pat(r, g=1.0):
    """a hand settling on a shoulder: soft fabric pat + a little cloth"""
    d = 0.35
    t = tt(d)
    pat = lp(r.standard_normal(len(t)), 900, 2) * np.exp(-t / 0.02) * np.clip(t / 0.003, 0, 1)
    y = pat + cloth(r, d, 0.35)
    return fades(y * g, 0.002, 0.05)


def flame_swell(r, dur, peak=0.85):
    """the push into the lantern flame: flame roar swelling to the frame-filling glow (anchor = end)"""
    n = ns(dur)
    t = np.arange(n) / SR
    u = np.clip(t / dur, 0, 1)
    env = u ** 2.2
    rn = colored(n, r, 1.6)
    roar = (lp(rn, 380, 2) * (1 - u) + lp(rn, 1300, 2) * u) * (1 + 0.25 * smooth_noise(n, r, 7.0))
    flick = bp(colored(n, r, 0.8), 600, 3500, 1) * (0.5 + 0.5 * smooth_noise(n, r, 11.0)) * 0.4
    whoosh = shape(colored(n, r, 0.9), lambda T, F: np.exp(-0.5 * (np.log2(np.maximum(F[:, None], 20) / (300 + 1500 * np.clip(T / dur, 0, 1) ** 2)[None, :]) / 0.9) ** 2), 1024, 256)
    y = (roar + flick + whoosh * 0.8) * env
    return widen(fades(y, 0.05, 0.02), r, 9, 0.8)


def fire_bed(n, r, inten, close=None):
    """campfire: roar + crackles + pops + sap hiss; inten (per-sample, ~0.6..1.3) drives all; close (per-sample 0..1)
    brightens the roar when the camera is right at the flames. Returns mono (the fire is a small source)."""
    i = np.clip(inten, 0, 2)
    c = np.zeros(n) if close is None else close
    fl = 1 + 0.35 * smooth_noise(n, r, 3.0) + 0.2 * smooth_noise(n, r, 9.0)
    roar = lp(colored(n, r, 1.7), 420, 2) * fl * i ** 1.6
    roar += bp(colored(n, r, 1.0), 300, 1800, 1) * fl * i ** 2 * (0.15 + 0.6 * c)
    ck = [ring(r, 0.012, [r.uniform(1400, 5200), r.uniform(3000, 8000)], r.uniform(0.0008, 0.002), 0.9) for _ in range(8)]
    crk = texture(n, r, 5 + 30 * i ** 2.2, ck, sigma=0.8)
    pk = []
    for _ in range(4):
        d = 0.05
        tl = tt(d)
        pk.append(bp(r.standard_normal(len(tl)), 350, 3000, 1) * np.exp(-tl / 0.007) + np.sin(TAU * r.uniform(110, 180) * tl) * np.exp(-tl / 0.012) * 0.6)
    pops = texture(n, r, 0.5 * i ** 2, pk, sigma=0.5)
    sap = bp(colored(n, r, 0.3), 2500, 8000, 1) * (0.5 + 0.5 * smooth_noise(n, r, 0.4)) * 0.05 * i
    return roar * 0.3 + crk * 0.32 + pops * 0.5 + sap * 1.3


def fire_flare(r, g=1.0, dur=1.6):
    """a flare of the fire (paper / newspaper catching): soft 'fwoomp', roar surge, a crackle burst"""
    n = ns(dur)
    t = np.arange(n) / SR
    e = np.clip(t / 0.12, 0, 1) ** 1.5 * np.exp(-np.maximum(t - 0.12, 0) / 0.45)
    whf = shape(colored(n, r, 1.1), lambda T, F: np.exp(-0.5 * (np.log2(np.maximum(F[:, None], 20) / (250 + 1100 * np.exp(-np.maximum(T - 0.1, 0) / 0.3))[None, :]) / 1.0) ** 2), 1024, 256)
    thump = lp(r.standard_normal(n), 160, 2) * np.exp(-t / 0.08) * np.clip(t / 0.02, 0, 1) * 1.2
    crk = texture(n, r, 80 * np.exp(-t / 0.4), [ring(r, 0.01, [r.uniform(1500, 6000)], 0.0012, 1.0) for _ in range(5)], sigma=0.7) * 0.4
    return widen(fades((whf * e * 1.2 + thump + crk) * g, 0.004, 0.2), r, 9, 0.7)


def paper_burn(r, dur, g=1.0):
    """paper burning in the fire: fine high crackle, curling ticks, a soft flame flutter, dying out"""
    n = ns(dur)
    t = np.arange(n) / SR
    e = np.clip(t / 0.15, 0, 1) * np.clip((dur - t) / (dur * 0.6), 0, 1) ** 1.2
    crk = texture(n, r, 25 + 160 * e, [ring(r, 0.006, [r.uniform(3000, 9000)], 0.0006, 1.0) for _ in range(6)], sigma=0.7)
    curl = texture(n, r, 6 * e + 0.5, [grain(r, 0.03, 1200, 5000, 0.01) for _ in range(3)], sigma=0.5) * 0.6
    flut = bp(colored(n, r, 0.9), 400, 2500, 1) * (0.5 + 0.5 * smooth_noise(n, r, 8.0)) * 0.25
    return fades((crk * 0.35 + curl + flut) * e * g, 0.01, 0.1)


def plane_far(r, dur, f_eng=78.0, dop=0.05):
    """a far piston plane passing overhead, unseen above the canopy: engine harmonics + prop buzz, slight Doppler,
    swelling in and fading, phasing through the air"""
    n = ns(dur)
    t = np.arange(n) / SR
    u = t / dur
    fac = 1 + dop * np.cos(np.pi * np.clip(u, 0, 1))
    f = f_eng * fac * (1 + 0.004 * smooth_noise(n, r, 0.5))
    ph = phase(f)
    y = np.zeros(n)
    for k in range(1, 18):
        a = (1 / k ** 0.9) * (1.4 if k in (3, 6) else 1.0)
        y += a * np.sin(k * ph + r.uniform(0, TAU))
    y *= 1 + 0.25 * np.sin(ph / 2)
    y += 0.4 * lp(colored(n, r, 1.2), 600, 2)
    y = lp(y, 1100, 2)
    d = (0.002 + 0.006 * (0.5 + 0.5 * smooth_noise(n, r, 0.3)))
    idx = np.clip(np.arange(n) - (d * SR).astype(int), 0, n - 1)
    y = 0.7 * y + 0.5 * y[idx]
    e = np.sin(np.pi * np.clip(u, 0, 1)) ** 1.6
    return fades(y * e, 0.3, 0.6)


def paper_flap_kernels(r, k=8, lo=900, hi=6000):
    out = []
    for _ in range(k):
        d = r.uniform(0.012, 0.035)
        tl = tt(d)
        out.append(bp(r.standard_normal(len(tl)), lo * r.uniform(0.7, 1.3), hi, 1) * np.sin(np.pi * tl / d) ** 2)
    return out


def papers_falling(n, r, dens):
    """thousands of papers drifting down through the canopy hole: flutter texture (stereo, random flutter rates) +
    near papers that flutter past + soft landings on leaves; dens = per-sample density 0..1"""
    out = np.zeros((2, n))
    ks = paper_flap_kernels(r)
    for ch in range(2):
        out[ch] = texture(n, r, 260 * dens, ks, sigma=0.6) * 0.45
    tm = 0.2
    while tm < n / SR - 1.0:
        k = ns(tm)
        if dens[min(k, n - 1)] > 0.15 and r.uniform() < dens[min(k, n - 1)]:
            out_ = paper_flutter_one(r, r.uniform(0.8, 2.0), r.uniform(4, 8))
            place(out, pan(out_ * r.uniform(0.4, 1.0), r.uniform(-0.9, 0.9)), tm)
        tm += r.exponential(0.22) + 0.05
    land = texture(n, r, 25 * np.roll(dens, ns(1.8)), [grain(r, 0.02, 1500, 7000, 0.005) for _ in range(4)], sigma=0.5) * 0.25
    out += widen(land, r, 7, 1.0)
    return out


def paper_flutter_one(r, dur, rate):
    """one sheet fluttering down near the lens: periodic flaps, swelling then fading"""
    n = ns(dur)
    t = np.arange(n) / SR
    rt = rate * (1 + 0.15 * smooth_noise(n, r, 1.0))
    m = (0.5 + 0.5 * np.sin(phase(rt))) ** 4
    y = bp(colored(n, r, 0.4), 1100, 6500, 1) * m * np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.2
    return fades(y, 0.02, 0.05)


def paper_catch(r, g=1.0):
    """a falling sheet caught in the hand: a crisp crumple + tension snap (anchor = the grab)"""
    pre = 0.04
    n = ns(0.5)
    t = np.arange(n) / SR
    crk = texture(n, r, 900 * np.exp(-np.maximum(t - pre, 0) / 0.06) * (t > pre - 0.01), [ring(r, 0.006, [r.uniform(2000, 7000)], 0.0009, 1.0) for _ in range(6)], sigma=0.6)
    snap = bp(r.standard_normal(n), 1500, 7000, 2) * np.exp(-np.maximum(t - pre, 0) / 0.01) * (t >= pre) * 0.9
    rus = cloth(r, 0.5, 0.35, 1.3)
    return fades((crk * 0.5 + snap + rus) * g, 0.002, 0.06), pre


def paper_handle(r, dur, g=1.0, density=6.0):
    """holding / reading a sheet: sparse small crinkles and soft rustles"""
    n = ns(dur)
    y = texture(n, r, density, [grain(r, r.uniform(0.03, 0.08), 1200, 6500, 0.02) for _ in range(5)], sigma=0.5) * 0.5
    y += texture(n, r, density * 4, [ring(r, 0.005, [r.uniform(2500, 7000)], 0.0008, 1.0) for _ in range(4)], sigma=0.6) * 0.25
    return fades(y * g, 0.02, 0.05)


def paper_flick(r, g=1.0):
    """the wind-up and the flick into the fire: rustle, a quick airy whip, the sheet flapping away (anchor = flick)"""
    pre = 0.25
    n = ns(0.8)
    t = np.arange(n) / SR
    y = np.zeros(n)
    y[:ns(pre)] += paper_handle(r, pre, 0.8, 18)
    u = t - pre
    whip = shape(colored(n, r, 0.6), lambda T, F: np.exp(-0.5 * (np.log2(np.maximum(F[:, None], 20) / (1500 + 3000 * np.exp(-np.maximum(T - pre, 0) / 0.05))[None, :]) / 0.7) ** 2), 512, 128)
    y += whip * np.where(u > -0.06, np.clip((u + 0.06) / 0.06, 0, 1) * np.exp(-np.maximum(u, 0) / 0.07), 0) * 1.2
    fl = paper_flutter_one(r, 0.45, 9.0)
    y[ns(pre + 0.04):ns(pre + 0.04) + len(fl)] += fl[: n - ns(pre + 0.04)] * 0.6
    return fades(y * g, 0.005, 0.05), pre


def paper_unfold(r, dur=0.55, g=1.0):
    """a folded order opened: stiff crackle along the fold, a soft 'pop' as it flattens at the end"""
    n = ns(dur + 0.2)
    t = np.arange(n) / SR
    e = np.clip(t / 0.05, 0, 1) * np.clip((dur - t) / 0.1, 0, 1)
    crk = texture(n, r, 40 + 260 * e, [ring(r, 0.006, [r.uniform(1800, 6500), r.uniform(4000, 9000)], 0.001, 1.0) for _ in range(6)], sigma=0.6) * e
    sw = bp(colored(n, r, 0.5), 900, 5000, 1) * e * 0.25
    pop = lp(r.standard_normal(n), 1800, 2) * np.exp(-np.maximum(t - dur, 0) / 0.015) * (t >= dur) * 0.7
    return fades((crk * 0.45 + sw + pop) * g, 0.005, 0.06)


def newspaper_tumble(r, dur):
    """a torn newspaper blowing in: lower, heavier flapping in gusts, scraping the ground as it lands (anchor = 0)"""
    n = ns(dur)
    t = np.arange(n) / SR
    u = t / dur
    rt = 7 * (1 + 0.3 * smooth_noise(n, r, 1.2))
    m = (0.5 + 0.5 * np.sin(phase(rt))) ** 3
    gust = np.clip(0.4 + 0.6 * np.sin(np.pi * np.clip(u * 1.1, 0, 1)), 0, 1)
    flap = bp(colored(n, r, 0.6), 350, 4500, 1) * m * gust
    scrape = bp(colored(n, r, 0.4), 1200, 6000, 1) * np.clip((u - 0.8) / 0.1, 0, 1) * np.exp(-np.maximum(u - 0.9, 0) * dur / 0.15) * 0.5
    land = lp(r.standard_normal(n), 900, 2) * np.exp(-np.maximum(t - dur * 0.88, 0) / 0.02) * (t >= dur * 0.88) * 0.8
    return fades(flap + scrape + land, 0.08, 0.1)


def paper_ignite(r, g=1.0):
    """a paper edge catching fire: a soft 'fwip' + first crackles (anchor = the catch)"""
    pre = 0.03
    n = ns(0.7)
    t = np.arange(n) / SR
    u = t - pre
    fw = bp(colored(n, r, 0.9), 500, 4000, 1) * np.where(u > 0, np.clip(u / 0.05, 0, 1) * np.exp(-u / 0.18), 0)
    crk = texture(n, r, 120 * np.exp(-np.maximum(u, 0) / 0.3) * (u > 0), [ring(r, 0.005, [r.uniform(2500, 8000)], 0.0007, 1.0) for _ in range(5)], sigma=0.6) * 0.4
    return fades((fw + crk) * g, 0.002, 0.08), pre


# ================================================================ voices: megaphone calls, far search parties
VOWELS = {"a": (750, 1200, 2500), "o": (480, 850, 2500), "u": (330, 800, 2300), "e": (500, 1750, 2500), "i": (300, 2250, 3000),
          "oi": None}


def formant_voice(r, dur, f0_pts, vowel_pts, breath=0.08, jitter=0.012, tilt=1.2):
    """wordless voice: glottal-ish source on a pitch contour [(t, f0)], formants following [(t, vowel)] (no consonants)"""
    n = ns(dur)
    t = np.arange(n) / SR
    f0 = np.interp(t, [p[0] for p in f0_pts], [p[1] for p in f0_pts]) * (1 + jitter * smooth_noise(n, r, 6.0))
    ph = phase(f0)
    src = np.zeros(n)
    K = int(min(40, 4500 / max(f0.min(), 60)))
    for k in range(1, K + 1):
        src += np.sin(k * ph) / k ** tilt
    src += breath * colored(n, r, 0.5)
    vt = [p[0] for p in vowel_pts]
    Fk = [np.array([VOWELS[p[1]][j] for p in vowel_pts], float) for j in range(3)]
    Bw = [90.0, 130.0, 200.0]
    Ag = [1.0, 0.6, 0.3]

    def g(T, F):
        G = np.zeros((len(F), len(T)))
        for j in range(3):
            fj = np.interp(T, vt, Fk[j])
            G += Ag[j] * np.exp(-0.5 * ((F[:, None] - fj[None, :]) / Bw[j]) ** 2)
        return G
    y = shape(src, g, 1024, 256)
    return y


def megaphone(x, r, drive=2.2):
    """through a 1950s loudspeaker horn: narrow band, honk, soft clipping, a little buzz"""
    y = bp(x, 450, 3400, 2)
    y = peq(y, 1500, 8, 1.2)
    y = y / (np.max(np.abs(y)) + 1e-9)
    y = np.tanh(drive * y) / np.tanh(drive)
    y = bp(y, 500, 3800, 1)
    return y


def loudspeaker_call(r, dur=1.4, f0=(170, 215, 160), vowels=("o", "o", "i", "i"), far=1.0):
    """one wordless call over the jungle from a far loudspeaker ('o-oi'), honk + soft clip; returns mono (dry)"""
    f0p = [(0.0, f0[0]), (dur * 0.35, f0[1]), (dur * 0.8, f0[2]), (dur, f0[2] * 0.95)]
    vp = [(dur * k / (len(vowels) - 1), v) for k, v in enumerate(vowels)]
    v = formant_voice(r, dur, f0p, vp, 0.05)
    e = np.clip(np.arange(len(v)) / SR / 0.08, 0, 1) * np.clip((dur - np.arange(len(v)) / SR) / 0.25, 0, 1)
    y = megaphone(v * e, r)
    return lp(y, 2600 / far, 1)


def valley_echo(x, r, taps=((0.42, 0.5, -0.6), (0.93, 0.32, 0.55), (1.55, 0.2, -0.3), (2.3, 0.12, 0.4)), tail_lp=1800):
    """slapback echoes off far hills / tree walls (each later tap darker), stereo; x mono"""
    n = len(x) + ns(taps[-1][0] + 0.5)
    out = np.zeros((2, n))
    place(out, pan(x, 0.0), 0.0)
    y = x
    for d, g, p in taps:
        y = lp(y, tail_lp, 1)
        place(out, pan(y * g, p), d)
    return out


def far_voice(r, dur=None):
    """a far wordless shout of a searcher ('hey' / 'oi' / 'ho'), dark and small"""
    dur = dur or r.uniform(0.35, 0.7)
    f0 = r.uniform(130, 190)
    v = r.choice(["a", "o", "e"])
    v2 = r.choice(["i", "o", "a"])
    x = formant_voice(r, dur, [(0, f0 * 0.95), (dur * 0.3, f0 * 1.15), (dur, f0 * 0.85)], [(0, v), (dur, v2)], 0.1)
    x *= np.sin(np.pi * np.clip(np.arange(len(x)) / SR / dur, 0, 1)) ** 0.7
    return lp(hp(x, 250), 1500, 2)


def search_party(n, r, density=0.6, far=1.0):
    """far search parties combing the jungle: occasional shouts, low murmur, brush crashing, a far whistle"""
    out = np.zeros((2, n))
    tm = r.uniform(0.2, 1.2)
    while tm < n / SR - 1.0:
        x = far_voice(r)
        place(out, pan(x * r.uniform(0.4, 1.0), r.uniform(-0.9, 0.9)), tm)
        tm += r.exponential(1 / density) + 0.4
    mur = np.zeros(n)
    tm = 0.0
    while tm < n / SR - 0.4:
        d = r.uniform(0.15, 0.35)
        mur_ = formant_voice(r, d, [(0, r.uniform(100, 140)), (d, r.uniform(90, 130))], [(0, r.choice(list("aoe"))), (d, r.choice(list("aoeiu")))], 0.15)
        put1(mur, mur_ * np.sin(np.pi * np.arange(len(mur_)) / len(mur_)) * r.uniform(0.2, 0.6), tm)
        tm += d + r.exponential(0.12)
    out += widen(lp(mur, 900, 2) * 0.35, r, 15, 1.0)
    brush = np.zeros(n)
    tm = r.uniform(0, 1)
    while tm < n / SR - 0.5:
        L = r.uniform(0.2, 0.6)
        b = leaves(ns(L), r, 600, 600, 4000, 0.4) * np.sin(np.pi * np.linspace(0, 1, ns(L)))
        put1(brush, b * r.uniform(0.3, 1.0), tm)
        if r.uniform() < 0.3:
            put1(brush, twig_snap(r) * 0.6, tm + r.uniform(0, L))
        tm += r.exponential(1.2) + 0.3
    out += pan(lp(brush, 2500, 1) * 0.5, r.uniform(-0.6, 0.6))
    return out * far


def twig_snap(r):
    d = 0.08
    t = tt(d)
    return (bp(r.standard_normal(len(t)), 1200, 6000, 1) * np.exp(-t / 0.006) + ring(r, d, [r.uniform(900, 1800)], 0.01) * 0.5)


# ================================================================ people: steps, gear, sitting
def footstep_leaves(r, weight=1.0, boot=1.0, crunch=1.0, wet=0.0):
    """a step on the jungle floor: heel thud, leaf-litter crunch, the odd twig (anchor = heel strike at 0.01 s)"""
    d = 0.35
    t = tt(d)
    heel = lp(r.standard_normal(len(t)), 180, 2) * np.exp(-t / 0.025) * np.clip(t / 0.004, 0, 1) * 1.4 * boot
    heel += np.sin(TAU * r.uniform(70, 100) * t) * np.exp(-t / 0.03) * 0.6 * boot
    e = np.clip((t - 0.005) / 0.01, 0, 1) * np.exp(-np.maximum(t - 0.015, 0) / r.uniform(0.05, 0.09))
    cr = texture(len(t), r, 1200 * e + 20, [ring(r, 0.005, [r.uniform(1500, 6500)], 0.0009, 1.0) for _ in range(6)], sigma=0.7) * e
    rus = bp(colored(len(t), r, 0.6), 700, 5000, 1) * e * 0.35
    y = heel + (cr * 0.45 + rus) * crunch
    if r.uniform() < 0.18:
        put1(y, twig_snap(r) * 0.5, r.uniform(0.02, 0.08))
    if wet:
        y += bp(r.standard_normal(len(t)), 300, 2000, 1) * np.exp(-t / 0.05) * 0.3 * wet
    return fades(y * weight, 0.001, 0.05)


def gear_rattle(r, g=1.0, dur=0.25, metal=1.0):
    """sling swivels / buckles / a canteen knocking: a few small clinks + canvas"""
    n = ns(dur)
    y = np.zeros(n)
    for k in range(int(r.integers(2, 5))):
        c = modal(0.08, [(r.uniform(1800, 3200), 0.6, 0.02), (r.uniform(4200, 6800), 0.3, 0.01)], r) * metal
        c += lp(r.standard_normal(ns(0.08)), 900, 2) * np.exp(-tt(0.08) / 0.01) * 0.4
        put1(y, c * r.uniform(0.3, 1.0), r.uniform(0, dur * 0.7))
    y += cloth(r, dur, 0.3, 1.0, 0.5)
    return fades(y * g, 0.002, 0.03)


def log_creak(r, dur=0.4, g=1.0):
    """weight leaving a log: a short woody stick-slip creak"""
    n = ns(dur)
    t = np.arange(n) / SR
    rate = 90 + 60 * t / dur
    ph = np.cumsum(rate * (1 + 0.12 * r.standard_normal(n) * 0.2)) / SR
    pulses = (np.diff(np.floor(ph), prepend=0) > 0).astype(float) * r.uniform(0.5, 1.0, n)
    y = signal.lfilter(*signal.butter(2, [200 / (SR / 2), 1600 / (SR / 2)], "band"), pulses)
    y = sum(reson(y, f, q) * a for f, q, a in [(310, 12, 1.0), (620, 10, 0.6), (1150, 8, 0.3)])
    return fades(y * np.sin(np.pi * t / dur) * g, 0.01, 0.05)


def sit_leaves(r, g=1.0):
    """sitting down on the leaf litter: cloth, a soft body thump, leaves crunching (anchor = contact)"""
    pre = 0.35
    n = ns(pre + 0.6)
    t = np.arange(n) / SR
    y = np.zeros(n)
    y[: ns(pre + 0.4)] += cloth(r, pre + 0.4, 0.6, 1.0, 0.4)
    u = t - pre
    th = lp(r.standard_normal(n), 220, 2) * np.where(u > 0, np.exp(-u / 0.05), 0) * 1.4
    e = np.where(u > 0, np.exp(-u / 0.15), 0)
    cr = texture(n, r, 700 * e, [ring(r, 0.005, [r.uniform(1500, 6000)], 0.0009, 1.0) for _ in range(5)], sigma=0.6) * 0.5
    return fades((y + th + cr) * g, 0.01, 0.08), pre


def backpack_down(r, g=1.0):
    """a backpack set down on the ground: canvas thump, frame knock, buckle jingle (anchor = thump)"""
    pre = 0.02
    n = ns(0.6)
    t = np.arange(n) / SR
    u = t - pre
    th = lp(r.standard_normal(n), 300, 2) * np.where(u > 0, np.exp(-u / 0.06), 0) * 1.3
    knock = np.zeros(n)
    put1(knock, modal(0.12, [(r.uniform(250, 330), 0.6, 0.03), (r.uniform(700, 900), 0.3, 0.015)], r), pre + 0.01)
    jin = np.zeros(n)
    put1(jin, gear_rattle(r, 0.6, 0.3), pre + 0.02)
    return fades((th + knock * 0.5 + jin) * g, 0.002, 0.08), pre


def flashlight_click(r, on=True, g=1.0):
    """a 1970s flashlight slide switch: two-part plastic/metal click"""
    n = ns(0.12)
    y = np.zeros(n)
    c1 = ring(r, 0.03, [r.uniform(2800, 3600), r.uniform(5200, 6400)], 0.0016, 1.2)
    c2 = ring(r, 0.03, [r.uniform(1800, 2400), r.uniform(4200, 5200)], 0.0022, 0.8)
    put1(y, c1 * (1.0 if on else 0.8), 0.0)
    put1(y, c2 * (0.6 if on else 0.9), 0.012 if on else 0.018)
    y += lp(r.standard_normal(n), 900, 2) * np.exp(-tt(0.12) / 0.008) * 0.3
    return fades(y * g, 0.0005, 0.03)


def bulb_hum(n, r):
    """the faintest filament / battery whine of an old flashlight (mono)"""
    t = np.arange(n) / SR
    y = 0.6 * np.sin(TAU * 118 * t) + 0.3 * np.sin(TAU * 236 * t) + 0.12 * np.sin(TAU * 3540 * t) * (1 + 0.2 * smooth_noise(n, r, 3))
    return y * (1 + 0.1 * smooth_noise(n, r, 1.0))


def rifle_ground(r, g=1.0):
    """a rifle butt set on the ground at order arms: dull wooden knock on earth + sling clink"""
    d = 0.4
    t = tt(d)
    thud = lp(r.standard_normal(len(t)), 400, 2) * np.exp(-t / 0.02) * 1.2
    wood = modal(d, [(r.uniform(180, 230), 0.6, 0.035), (r.uniform(480, 560), 0.4, 0.02), (r.uniform(1100, 1300), 0.15, 0.01)], r)
    y = thud + wood
    put1(y, gear_rattle(r, 0.5, 0.2), 0.02)
    return fades(y * g, 0.001, 0.08)


def rifle_lay(r, g=1.0):
    """the rifle laid down on the leaf litter: a clear but gentle wooden thunk (stock) + metal clink (barrel / bolt)
    a few ms later + leaves settling (anchor = stock contact)"""
    d = 0.9
    t = tt(d)
    stock = modal(d, [(r.uniform(150, 175), 0.9, 0.06), (r.uniform(360, 420), 0.6, 0.04), (r.uniform(820, 900), 0.3, 0.02)], r)
    stock += lp(r.standard_normal(len(t)), 600, 2) * np.exp(-t / 0.015) * 0.9
    y = stock
    metal = modal(0.6, [(1480, 0.5, 0.12), (2690, 0.35, 0.08), (4110, 0.25, 0.05), (5980, 0.12, 0.03)], r)
    metal += bp(r.standard_normal(ns(0.6)), 2000, 8000, 1) * np.exp(-tt(0.6) / 0.004) * 0.5
    put1(y, metal * 0.45, 0.055)
    e = np.exp(-np.maximum(t - 0.01, 0) / 0.18) * (t > 0.005)
    lv = texture(len(t), r, 500 * e, [ring(r, 0.005, [r.uniform(1500, 6000)], 0.0009, 1.0) for _ in range(5)], sigma=0.6) * 0.3
    return fades((y + lv) * g, 0.001, 0.2)


# ================================================================ rain, wind, time
def rain_leaves(n, r, inten):
    """rain on the jungle leaves: hiss bed + thousands of drops (ticks on leaves, taps on broad leaves) + heavy drips;
    inten per-sample 0..1 (stereo, wide)"""
    out = np.zeros((2, n))
    for ch in range(2):
        hiss = bp(colored(n, r, 0.6), 700, 10000, 1) * inten ** 1.2 * 0.35
        ticks = texture(n, r, 2600 * inten, [ring(r, 0.005, [r.uniform(2500, 8000)], r.uniform(0.0004, 0.0012), 0.8) for _ in range(8)], sigma=0.6) * 0.12
        taps = texture(n, r, 260 * inten, [ring(r, 0.02, [r.uniform(500, 1500)], r.uniform(0.003, 0.008), 0.4) for _ in range(6)], sigma=0.5) * 0.15
        out[ch] = hiss + ticks + taps
    out += drips(n, r, 14 * inten) * 0.6
    return out


def rain_sizzle(n, r, k):
    """rain hissing on the embers (mono, at the fire)"""
    s = bp(colored(n, r, 0.2), 2500, 9000, 2) * (0.6 + 0.4 * smooth_noise(n, r, 5.0)) * 0.3
    pops = texture(n, r, 60 * k, [ring(r, 0.006, [r.uniform(3000, 9000)], 0.0008, 1.0) for _ in range(5)], sigma=0.6) * 0.15
    return (s + pops) * k


def wind_trees(n, r, w):
    """wind through the trees: gusty broad rustle + leaf grains, w per-sample 0..1"""
    gust = np.clip(0.55 + 0.45 * smooth_noise(n, r, 0.25), 0, 1.2)
    out = np.zeros((2, n))
    for ch in range(2):
        body = bp(colored(n, r, 1.2), 250, 3000, 1) * (w * gust) ** 1.3 * 0.4
        lv = leaves(n, r, 40 + 700 * (w * gust) ** 2, 1500, 8000) * 0.3
        out[ch] = body + lv
    return out


def time_air(n, r, k):
    """time-lapse air: a soft swirling wind whose band drifts (phaser-like); k per-sample 0..1"""
    nz = colored(n, r, 1.0)
    fcs = 500 * 2 ** (1.6 * (0.5 + 0.5 * smooth_noise(n, r, 0.35)))
    t = np.arange(n) / SR
    y = shape(nz, lambda T, F: np.exp(-0.5 * (np.log2(np.maximum(F[:, None], 20) / np.interp(T, t, fcs)[None, :]) / 0.6) ** 2), 2048, 512)
    y2 = shape(colored(n, r, 1.0), lambda T, F: np.exp(-0.5 * (np.log2(np.maximum(F[:, None], 20) / (1.9 * np.interp(T, t, fcs[::-1]))[None, :]) / 0.6) ** 2), 2048, 512)
    return np.stack([y * 0.8 + y2 * 0.4, y2 * 0.8 + y * 0.4]) * k[None, :]


def night_air(n, r):
    """open night air high over the island: a soft wide wind, distant surf far below"""
    t = np.arange(n) / SR
    g = 0.7 + 0.3 * smooth_noise(n, r, 0.2)
    out = stereo_noise(n, r, 1.5, 0.1) * 0.35 * g[None, :]
    out = lp(out, 1400, 1)
    out += 0.12 * bp(stereo_noise(n, r, 0.6, 0.1), 1200, 5000, 1) * g[None, :]
    sw = 0.6 + 0.4 * np.sin(TAU * t / 8.1)
    out += lp(stereo_noise(n, r, 1.5, 0.2), 700, 2) * 0.35 * sw[None, :]
    return out


def turn_air(r, dur=0.7, lo=300, hi=1500):
    """a soft camera-turn air movement"""
    n = ns(dur)
    t = np.arange(n) / SR
    e = np.sin(np.pi * t / dur) ** 2
    y = shape(colored(n, r, 0.9), lambda T, F: np.exp(-0.5 * (np.log2(np.maximum(F[:, None], 20) / (lo + (hi - lo) * np.sin(np.pi * np.clip(T / dur, 0, 1)))[None, :]) / 0.9) ** 2), 1024, 256)
    return widen(y * e, r, 11, 0.9)


# ================================================================ digital: ticks, glitches, decrypt, lock
def crush(x, bits=6, hold=4):
    q = 2 ** (bits - 1)
    y = np.round(x * q) / q
    idx = (np.arange(len(y)) // hold) * hold
    return y[np.minimum(idx, len(y) - 1)]


def tick(r, f=3200.0, g=1.0, dur=0.035):
    """a soft digital tick (the year label / counter flipping)"""
    t = tt(dur)
    y = np.sin(TAU * f * t) * np.exp(-t / 0.006) + 0.3 * r.standard_normal(len(t)) * np.exp(-t / 0.0015)
    return fades(hp(y, 900) * g, 0.0003, 0.01)


def glitch_burst(r, dur=0.16, g=1.0, f=2600.0):
    """a short understated glitch: bit-crushed noise flutter + a stepped blip + RGB-split stereo"""
    n = ns(dur)
    t = np.arange(n) / SR
    e = np.exp(-t / (dur * 0.4)) * np.clip(t / 0.002, 0, 1)
    gate = (np.floor(t * 90) % 2 == 0).astype(float) * 0.6 + 0.4
    nz = crush(bp(r.standard_normal(n), 800, 9000, 1), 5, 6) * 0.45
    steps = np.repeat(r.uniform(0.6, 1.6, n // ns(0.02) + 2), ns(0.02))[:n]
    bl = crush(np.sin(phase(f * steps)), 4, 3) * 0.35
    y = (nz + bl) * e * gate
    L = y
    R = np.roll(y, ns(0.004)) * 0.9
    return fades(np.stack([L, R]) * g, 0.0005, 0.02)


def glitch_lock(r, g=1.0):
    """the counter locking on 10,416: a quick glitch flutter, then a soft digital 'lock' (two ticks + a warm ping)"""
    n = ns(0.9)
    t = np.arange(n) / SR
    y = np.zeros((2, n))
    place(y, glitch_burst(r, 0.12, 0.8, 2200), 0.0)
    place(y, st(tick(r, 2400, 0.9)), 0.1)
    place(y, st(tick(r, 1800, 1.0)), 0.135)
    u = t - 0.135
    ping = (np.sin(TAU * 880 * t) + 0.4 * np.sin(TAU * 1760 * t) + 0.15 * np.sin(TAU * 2640 * t)) * np.where(u > 0, np.exp(-u / 0.35), 0) * np.clip(u / 0.004, 0, 1)
    thud = lp(r.standard_normal(n), 150, 2) * np.where(u > 0, np.exp(-u / 0.04), 0) * 0.9
    y += st(ping * 0.32 + thud)
    return fades(y * g, 0.0005, 0.2), 0.135


def decrypt_chatter(r, dur, rate0=30.0, rate1=8.0, f_lo=1500.0, f_hi=5200.0):
    """scrambled characters cycling: rapid soft data ticks / blips, thinning out as the letters lock"""
    n = ns(dur)
    t = np.arange(n) / SR
    rate = rate0 + (rate1 - rate0) * (t / dur)
    y = np.zeros((2, n))
    tm = 0.0
    while tm < dur:
        k = ns(tm)
        f = r.uniform(f_lo, f_hi)
        L = r.uniform(0.008, 0.02)
        tl = tt(L)
        b = crush(np.sin(TAU * f * tl), 5, 2) * np.exp(-tl / (L * 0.5)) * r.uniform(0.3, 1.0)
        place(y, pan(b, r.uniform(-0.5, 0.5)), tm)
        tm += 1.0 / max(1.0, rate[min(k, n - 1)]) * r.uniform(0.5, 1.5)
    hum = bp(r.standard_normal(n), 3000, 8000, 1) * 0.04 * (0.5 + 0.5 * np.sin(TAU * 60 * t))
    return fades(y + st(hum), 0.01, 0.05)


def letter_lock(r, f=1320.0, g=1.0):
    """one letter locking in: crisp tick + short bright ping"""
    t = tt(0.25)
    p = (np.sin(TAU * f * t) + 0.3 * np.sin(TAU * 2 * f * t)) * np.exp(-t / 0.06) * np.clip(t / 0.002, 0, 1)
    tk = np.pad(tick(r, f * 2.1, 0.8, 0.02), (0, len(t) - ns(0.02)))
    return fades(tk * 0.8 + p * 0.5, 0.0003, 0.04) * g


def padlock_click(r, g=1.0):
    """the padlock clicking open: a sharp shackle snap (metal) + spring ring + a small clunk (anchor = snap)"""
    n = ns(0.6)
    t = np.arange(n) / SR
    snap = ring(r, 0.6, [2480, 3920, 5710, 7600], 0.012, 1.5)
    snap *= np.clip(t / 0.0004, 0, 1)
    spring = modal(0.6, [(1210, 0.3, 0.09), (1873, 0.2, 0.07), (3020, 0.12, 0.05)], r)
    clunk = lp(r.standard_normal(n), 500, 2) * np.exp(-t / 0.012) * 0.9
    pre = np.zeros(n)
    put1(pre, ring(r, 0.03, [3300, 6100], 0.002, 1.0) * 0.35, 0.0)
    y = np.zeros(n)
    k = ns(0.045)
    y[k:] += (snap * 0.7 + spring + clunk)[: n - k]
    y += pre
    return widen(fades(y * g, 0.0003, 0.1), r, 3, 0.4), 0.045


def low_hit(r, f=43.6, g=1.0, dur=2.4):
    """soft cinematic low hit: sub thump with a pitch drop, felt-mallet body, long dark tail (anchor = 0)"""
    n = ns(dur)
    t = np.arange(n) / SR
    fq = f * (1 + 0.6 * np.exp(-t / 0.05))
    sub = np.sin(phase(fq)) * np.exp(-t / 0.6) * np.clip(t / 0.004, 0, 1)
    body = lp(r.standard_normal(n), 300, 2) * np.exp(-t / 0.06) * 0.7
    oct_ = np.sin(TAU * 2 * f * t) * np.exp(-t / 0.5) * 0.3
    air = lp(colored(n, r, 1.5), 600, 2) * np.exp(-t / 0.8) * 0.15
    return widen(fades(sub + body + oct_ + air, 0.0005, 0.5) * g, r, 9, 0.5)


def card_slide(r, dur=1.0):
    """the archive card sliding in: soft paper-on-air swish rising, a light settling tap (anchor = 0, lands at dur)"""
    n = ns(dur + 0.4)
    t = np.arange(n) / SR
    u = np.clip(t / dur, 0, 1)
    e = (1 - (1 - u) ** 5) * (1 - u) ** 0.5 + 0.05
    e *= np.clip(t / 0.05, 0, 1) * (t < dur + 0.05)
    sw = shape(colored(n, r, 0.8), lambda T, F: np.exp(-0.5 * (np.log2(np.maximum(F[:, None], 20) / (2400 - 1500 * np.clip(T / dur, 0, 1))[None, :]) / 0.9) ** 2), 1024, 256)
    tap = lp(r.standard_normal(n), 1500, 2) * np.exp(-np.maximum(t - dur, 0) / 0.012) * (t >= dur) * 0.6
    rus = paper_handle(r, dur + 0.4, 0.25, 5)
    return widen(fades(sw * e * 0.8 + tap + rus, 0.02, 0.1), r, 7, 0.6)


def shutter_soft(r, g=1.0):
    """an old leaf shutter: soft double click with a tiny spring whirr + a very soft flash 'fwip' (anchor = 0)"""
    n = ns(0.5)
    t = np.arange(n) / SR
    y = np.zeros(n)
    put1(y, ring(r, 0.04, [r.uniform(2200, 2600), r.uniform(4800, 5400)], 0.002, 0.8), 0.0)
    put1(y, ring(r, 0.04, [r.uniform(1700, 2000), r.uniform(3900, 4400)], 0.0025, 0.7) * 0.7, 0.045)
    wh = bp(r.standard_normal(n), 3000, 7000, 1) * np.where((t > 0.005) & (t < 0.045), 1.0, 0.0) * 0.08
    fl = bp(colored(n, r, 0.4), 4000, 12000, 1) * np.where(t > 0.06, np.exp(-(t - 0.06) / 0.09), 0) * np.clip((t - 0.06) / 0.01, 0, 1) * 0.22
    return widen(fades((y + wh + fl) * g, 0.0003, 0.08), r, 5, 0.5)


def shimmer(r, dur=1.0, f0=2637.0):
    """a very soft glassy shimmer (the light sweep over the photograph)"""
    n = ns(dur)
    t = np.arange(n) / SR
    e = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 2
    y = sum(np.sin(TAU * f0 * m * t + r.uniform(0, TAU)) * a for m, a in [(1.0, 0.5), (1.5, 0.3), (2.0, 0.2), (2.997, 0.12)])
    y *= 1 + 0.3 * np.sin(TAU * 7 * t)
    y += bp(r.standard_normal(n), 6000, 12000, 1) * 0.15
    return widen(y * e, r, 9, 0.9)


# ================================================================ real ambience loops (assets/ambience, ElevenLabs SFX)
import os as _os
import shutil as _shutil
AMB_DIR = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))), "assets", "ambience")
FFMPEG = _shutil.which("ffmpeg") or _os.path.join("G:" + _os.sep, "Generations", "tools", "bin", "ffmpeg.exe")
# usable section of each file (s): rain_leaves has a heavy downpour burst at 7.3 s, only its steady light rain loops
AMB_SECTIONS = {"night_jungle": (0.0, None), "day_jungle": (0.0, None), "rain_leaves": (0.15, 7.15), "night_beach": (0.0, None)}
_AMB = {}


def amb_load(name):
    """decode assets/ambience/<name>.mp3 -> stereo float at SR (cached)"""
    if name not in _AMB:
        import subprocess
        r = subprocess.run([FFMPEG, "-v", "error", "-i", _os.path.join(AMB_DIR, name + ".mp3"), "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"],
                           capture_output=True, check=True)
        x = np.frombuffer(r.stdout, np.float32).reshape(-1, 2).T.astype(np.float64)
        a, b = AMB_SECTIONS.get(name, (0.0, None))
        x = x[:, ns(a): (ns(b) if b else x.shape[1])]
        _AMB[name] = amb_level(x) if name == "day_jungle" else x
    return _AMB[name]


def amb_level(x, above=10.0, ratio=3.0, win=0.08):
    """tame the loudest moments of a loop (e.g. the two close bird calls of day_jungle, ~20 dB over its bed): a slow
    compressor above `above` dB over the loop's median level, so the bed itself can sit at the right level"""
    m = x.mean(0)
    k = max(1, ns(win))
    env = np.sqrt(np.convolve(m ** 2, np.ones(k) / k, mode="same")) + 1e-9
    db = 20 * np.log10(env)
    thr = np.median(db) + above
    gdb = -np.maximum(db - thr, 0) * (1 - 1 / ratio)
    gdb = np.convolve(gdb, np.ones(ns(0.15)) / ns(0.15), mode="same")
    return x * (10 ** (gdb / 20))[None, :]


def amb_loop(name, n, r, xfade=1.2, widen_ms=0.0, start=None):
    """n samples of a seamless loop of an ambience file: the tail is equal-power cross-faded into the head, playback
    starts at a random offset (so overlapping uses never line up)"""
    x = amb_load(name)
    L = x.shape[1]
    X = min(ns(xfade), L // 3)
    u = np.linspace(0, 1, X)
    z = x[:, :L - X].copy()
    z[:, :X] = x[:, :X] * np.sqrt(u)[None, :] + x[:, L - X:] * np.sqrt(1 - u)[None, :]
    Lz = z.shape[1]
    s0 = int(r.integers(0, Lz)) if start is None else ns(start) % Lz
    idx = (s0 + np.arange(n)) % Lz
    y = z[:, idx]
    if widen_ms:
        m = y.mean(0)
        d = ns(widen_ms / 1000)
        dl = np.pad(m, (d, 0))[:n]
        y = y + 0.35 * np.stack([dl, -dl])
    return y


# ================================================================ edit v2: family at the jungle edge, searchlight, time-lapse, year flip
def year_flip(r, g=1.0, big=False):
    """the big centred year flipping: a soft card swish up + a tick + a faint RGB-split crackle"""
    n = ns(0.2)
    t = np.arange(n) / SR
    sw = shape(colored(n, r, 0.6), lambda T, F: np.exp(-0.5 * (np.log2(np.maximum(F[:, None], 20) / (1800 + 3500 * np.clip(T / 0.12, 0, 1))[None, :]) / 0.7) ** 2), 512, 128)
    sw *= np.clip(t / 0.05, 0, 1) ** 1.5 * np.exp(-np.maximum(t - 0.05, 0) / 0.035)
    y = sw * (0.8 if big else 0.6)
    put1(y, tick(r, 2600, 0.7, 0.03), 0.045)
    cr = crush(bp(r.standard_normal(n), 2000, 9000, 1), 5, 5) * np.exp(-np.maximum(t - 0.05, 0) / 0.02) * (t > 0.045) * (0.18 if big else 0.1)
    y = y + cr
    return fades(np.stack([y, np.roll(y, ns(0.003)) * 0.92]) * g, 0.002, 0.02)


def searchlight_on(r, g=1.0, flick=8 / 30):
    """a big searchlight striking: contactor CLUNK, the arc sputtering through its flicker, settling into a buzz"""
    n = ns(0.9)
    t = np.arange(n) / SR
    clunk = lp(r.standard_normal(n), 700, 2) * np.exp(-t / 0.025) * 1.2 + modal(0.9, [(r.uniform(110, 140), 0.6, 0.06), (r.uniform(380, 460), 0.3, 0.03)], r)
    sp = np.zeros(n)
    tm = 0.01
    while tm < flick:
        put1(sp, grain(r, r.uniform(0.01, 0.03), 800, 9000, 0.006), tm)
        tm += r.uniform(0.02, 0.06)
    buzz = (np.sin(TAU * 100 * t) * 0.5 + np.sin(TAU * 200 * t) * 0.25 + bp(r.standard_normal(n), 1500, 7000, 1) * 0.15) * np.clip((t - 0.02) / 0.1, 0, 1) * 0.5
    return fades(clunk + sp * 0.6 + buzz, 0.001, 0.2) * g


def searchlight_hum(n, r):
    """a 1950s carbon-arc searchlight running: mains hum, arc hiss and a faint uneven fizz (mono)"""
    t = np.arange(n) / SR
    hum = np.sin(TAU * 100 * t) * 0.35 + np.sin(TAU * 200 * t + 0.4) * 0.12 + np.sin(TAU * 300 * t + 1.1) * 0.05 + np.sin(TAU * 50 * t) * 0.2
    hiss = bp(colored(n, r, 0.3), 2500, 9000, 1) * 0.22 * (1 + 0.15 * smooth_noise(n, r, 6.0))
    fizz = texture(n, r, 12, [grain(r, 0.008, 2000, 8000, 0.003) for _ in range(3)], sigma=0.5) * 0.12
    return hum * (1 + 0.05 * smooth_noise(n, r, 1.5)) + hiss + fizz


def cupped_call(r, dur=0.9, f0=(150, 190, 140), vowels=("o", "o", "i")):
    """the father calling with a cupped hand: a plain wordless shout (no horn), slightly muffled by the hand"""
    f0p = [(0.0, f0[0]), (dur * 0.35, f0[1]), (dur * 0.85, f0[2]), (dur, f0[2] * 0.95)]
    vp = [(dur * k / (len(vowels) - 1), v) for k, v in enumerate(vowels)]
    v = formant_voice(r, dur, f0p, vp, 0.08)
    e = np.clip(np.arange(len(v)) / SR / 0.06, 0, 1) * np.clip((dur - np.arange(len(v)) / SR) / 0.2, 0, 1)
    return lp(peq(hp(v * e, 180), 900, 4, 1.0), 3200, 2)


def breath_swell(r, pre=0.45, dur=1.6):
    """a soft breath / air swell rising into a moment and sighing away (anchor = the moment)"""
    n = ns(pre + dur)
    t = np.arange(n) / SR
    e = np.where(t < pre, (t / pre) ** 2.5, np.exp(-(t - pre) / 0.45))
    y = shape(colored(n, r, 1.0), lambda T, F: np.exp(-0.5 * (np.log2(np.maximum(F[:, None], 20) / (500 + 700 * np.exp(-np.abs(T - pre) / 0.4))[None, :]) / 1.0) ** 2), 1024, 256)
    return widen(fades(y * e, 0.02, 0.2), r, 11, 0.9), pre


def lapse_whoosh(r, dur=0.42, up=True):
    """one time-lapse switch (day <-> night): a short soft air swish"""
    n = ns(dur)
    t = np.arange(n) / SR
    e = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 2
    f0, f1 = (400, 1600) if up else (1500, 450)
    y = shape(colored(n, r, 0.9), lambda T, F: np.exp(-0.5 * (np.log2(np.maximum(F[:, None], 20) / (f0 * (f1 / f0) ** np.clip(T / dur, 0, 1))[None, :]) / 0.8) ** 2), 512, 128)
    return widen(y * e, r, 9, 0.8)


def lantern_creak(r, g=1.0):
    """the wire handle of a hand-held kerosene lantern creaking as it sways: a short metallic stick-slip squeak + tiny tick"""
    d = r.uniform(0.18, 0.3)
    n = ns(d)
    t = np.arange(n) / SR
    rate = r.uniform(140, 220) * (1 + 0.3 * np.sin(np.pi * t / d))
    ph = np.cumsum(rate) / SR
    pulses = (np.diff(np.floor(ph), prepend=0) > 0).astype(float) * r.uniform(0.5, 1.0, n)
    y = sum(reson(pulses, f, q) * a for f, q, a in [(r.uniform(1700, 2100), 25, 1.0), (r.uniform(3300, 3900), 20, 0.5), (r.uniform(5200, 6000), 15, 0.25)])
    y = y * np.sin(np.pi * t / d) ** 1.5
    put1(y, ring(r, 0.03, [r.uniform(2600, 3400)], 0.003, 0.6) * 0.05, 0.0)
    return fades(y * g, 0.003, 0.03)
