# Procedural sound for Glitch History video 02 "Mona Lisa" (own numpy / scipy synthesis: no samples, no recordings).
# Builds on the video-01 kit (sfx_onoda_gen.py is imported read-only as a library: helpers, cloth, paper, digital
# unlock, low hit, whooshes) and adds the places and actions of 1911-2025 Paris:
#   beds    Paris street 1911 (far horses + carriages on cobbles, harness bells, sparrows, murmur), big museum hall
#           (air, far steps, reverb murmur), stairwell, police room (lamp hum, wall clock), attic at dusk (pigeons, roof
#           creaks, candle), Alpine wind, Florence through the window (swifts, far bells, street), evening hotel, prison
#           cell (stone air, drips, far clanks), crowds (1910 visitors, hushed queue, excited 1914 crowd, today's tourists),
#           night gallery (hum, HVAC), alarm bell + siren, steam train, film crackle for the sepia memories
#   events  footsteps on cobbles / parquet / stone / wood / marble, door knob rattle, key turn, doors (open, close,
#           creak), knocks, lamp switch, step stool, the frame lifting off its hooks, the trunk lid / false bottom /
#           slam, glass clinks, magnifier, bed creaks, cell door bolt + clank, mule bell, staff taps, hooves, newspapers
#           (flock, swoop, flips, slap), magnesium flash + box-camera shutter, phone shutters, crowd gasp, breaths,
#           glass shatter + debris, vest swish, era-morph sparkle, reflection shimmer, whooshes into dark / light
# Every function returns mono (n,) or stereo (2, n) at dsp.SR (some return (signal, anchor seconds)).
import numpy as np
from scipy import ndimage, signal
from dsp import (SR, TAU, ns, tt, lp, hp, bp, peq, shelf, reson, resbank, colored, smooth_noise, fades, shape, phase, modal, pan, st,
                 widen, place)
from sfx_onoda_gen import (per_sample, pan_t, addm, put1, events, texture, grain, ring, env_ad, hann_env, stereo_noise, dist_filter,
                           cloth, cloth_snap, hand_pat, paper_flap_kernels, paper_flutter_one, paper_catch, paper_handle, paper_flick,
                           paper_unfold, newspaper_tumble, formant_voice, VOWELS, log_creak, gear_rattle, flashlight_click, bulb_hum,
                           drips, turn_air, lapse_whoosh, breath_swell, crush, tick, glitch_burst, decrypt_chatter, letter_lock,
                           padlock_click, low_hit, card_slide, shutter_soft, shimmer, lantern_creak, twig_snap, time_air, leaves,
                           year_flip)


# ================================================================ generic: air moves, transitions
def _band_sweep(n, r, fc, width=0.9, slope=0.9, nper=1024):
    t = np.arange(n) / SR
    return shape(colored(n, r, slope), lambda T, F: np.exp(-0.5 * (np.log2(np.maximum(F[:, None], 20) / np.interp(T, t, fc)[None, :]) / width) ** 2), nper, nper // 4)


def whoosh(r, dur=0.8, lo=250.0, hi=2400.0, peak=0.6, width=0.9, slope=0.9, tail=3.5):
    """an air whoosh past the lens: a band of noise sweeping lo -> hi with a swell peaking at `peak` (0..1 of dur),
    then sighing back down; stereo. Returns (x, anchor = the peak)"""
    n = ns(dur)
    u = np.arange(n) / n
    env = np.where(u < peak, (u / peak) ** 2.4, np.exp(-(u - peak) / max(1 - peak, 1e-3) * tail))
    fc = lo * (hi / lo) ** np.where(u < peak, u / peak, 1 - 0.6 * (u - peak) / max(1 - peak, 1e-3))
    y = _band_sweep(n, r, fc, width, slope) * env
    return fades(widen(y, r, 9, 0.9), 0.01, 0.05), peak * dur


def into_dark(r, dur=0.9, thump=0.6):
    """pushing into darkness: a low whoosh falling in pitch + a soft sub thump as the frame goes black (anchor = black)"""
    n = ns(dur + 0.8)
    t = np.arange(n) / SR
    u = np.clip(t / dur, 0, 1)
    env = np.where(t < dur, u ** 2.0, np.exp(-(t - dur) / 0.18))
    fc = 900 * (140 / 900) ** u
    y = _band_sweep(n, r, fc, 0.8, 1.2) * env
    k = t - dur
    th = np.where(k > 0, np.sin(TAU * (48 + 30 * np.exp(-np.maximum(k, 0) / 0.05)) * k) * np.exp(-np.maximum(k, 0) / 0.35), 0) * thump
    out = widen(y, r, 11, 0.9) + st(th * 1.2)
    return fades(out, 0.02, 0.1), dur


def into_light(r, dur=1.0, bright=1.0):
    """pushing into a flood of light / white: an airy riser (noise climbing into the highs) + a faint glassy shimmer that
    blooms at the white (anchor = white)"""
    n = ns(dur + 0.9)
    t = np.arange(n) / SR
    u = np.clip(t / dur, 0, 1)
    env = np.where(t < dur, u ** 2.2, np.exp(-(t - dur) / 0.3))
    fc = 500 * (6500 * bright / 500) ** u
    y = _band_sweep(n, r, fc, 1.0, 0.7) * env
    sh = np.zeros(n)
    for f in (1760.0, 2637.0, 3520.0, 5274.0):
        sh += np.sin(TAU * f * (1 + 0.002 * np.sin(TAU * r.uniform(3, 6) * t)) * t + r.uniform(0, TAU))
    sh *= np.where(t < dur, u ** 4, np.exp(-(t - dur) / 0.5)) * 0.05
    return fades(widen(y, r, 9, 0.9) + pan(sh, 0.0) * 0.7, 0.02, 0.15), dur


# ================================================================ footsteps
SURF = {   # (body modes [(f, q, gain)], click band, grit)
    "cobble": ([(180, 6, 0.7), (520, 7, 0.4), (1900, 6, 0.3)], (1800, 7000), 0.5),
    "stone": ([(160, 5, 0.6), (700, 6, 0.3), (2600, 8, 0.25)], (2000, 8000), 0.15),
    "parquet": ([(130, 6, 0.9), (330, 9, 0.6), (780, 10, 0.35), (1450, 9, 0.2)], (1500, 6000), 0.05),
    "wood": ([(105, 6, 1.0), (240, 9, 0.7), (520, 10, 0.4), (1100, 9, 0.2)], (1200, 5000), 0.1),
    "marble": ([(190, 6, 0.5), (900, 8, 0.3), (3200, 10, 0.3)], (2400, 9000), 0.0),
    "gravel": ([(150, 4, 0.5)], (900, 6000), 1.0),
}


def step(r, surface="stone", shoe="leather", w=1.0):
    """one footstep (anchor = heel strike at 0): heel click + body thud through the floor's modes, a softer toe 50-90 ms
    later, a little grit / squeak by surface and shoe"""
    d = 0.32
    t = tt(d)
    n = len(t)
    modes, (clo, chi), grit = SURF[surface]
    heavy = {"leather": 1.0, "boot": 1.4, "sneaker": 0.7, "soft": 0.45, "toy": 0.35}[shoe]
    imp = np.zeros(n)
    imp[0] = 1.0
    toe_at = ns(r.uniform(0.05, 0.09))
    imp[toe_at] = r.uniform(0.35, 0.6)
    exc = lp(imp, 2200 if shoe in ("leather", "boot", "toy") else 1200, 1)
    body = resbank(exc, [(f * r.uniform(0.93, 1.07), q, g) for f, q, g in modes]) * 3.0 * heavy
    clickamp = {"leather": 1.0, "boot": 0.7, "sneaker": 0.25, "soft": 0.1, "toy": 1.3}[shoe]
    cl = bp(r.standard_normal(n), clo, chi, 1) * (np.exp(-t / 0.0035) + 0.45 * np.exp(-np.maximum(t - toe_at / SR, 0) / 0.003) * (t >= toe_at / SR))
    y = body + cl * clickamp * 0.8
    y += lp(r.standard_normal(n), 260, 2) * np.exp(-t / 0.018) * 0.8 * heavy
    if grit:
        e = np.exp(-t / 0.06)
        y += texture(n, r, 900 * e * grit + 5, [ring(r, 0.004, [r.uniform(2000, 7000)], 0.0007, 1.0) for _ in range(5)], sigma=0.6) * e * 0.35
    if shoe == "sneaker" and r.uniform() < 0.25:
        sq = np.sin(TAU * np.cumsum(r.uniform(1800, 2600) * (1 + 0.15 * np.sin(TAU * 30 * t))) / SR) * np.exp(-((t - 0.04) / 0.02) ** 2) * 0.25
        y += sq
    if shoe == "toy":
        y = hp(y, 500, 1)
    return fades(y * w, 0.0005, 0.06)


def scuff(r, surface="stone", g=1.0, dur=0.22):
    """a shoe scuffing / turning on the spot"""
    n = ns(dur)
    t = np.arange(n) / SR
    e = np.sin(np.pi * t / dur) ** 1.5
    modes, (clo, chi), grit = SURF[surface]
    y = bp(colored(n, r, 0.4), clo * 0.5, chi * 0.8, 1) * e * 0.5
    y += texture(n, r, 500 * e + 5, [ring(r, 0.004, [r.uniform(1500, 6000)], 0.0008, 1.0) for _ in range(4)], sigma=0.5) * 0.3 * (0.3 + grit)
    return fades(y * g, 0.004, 0.03)


def hall_steps(n, r, rate=1.5, surface="parquet", shoe="leather"):
    """far footsteps texture in a big hall (several walkers at random cadences), mono, dry (reverb added by the room)"""
    y = np.zeros(n)
    nw = max(1, int(rate))
    for k in range(nw):
        per = r.uniform(0.48, 0.6)
        tm = r.uniform(0, 1.5)
        g = r.uniform(0.3, 1.0)
        on = r.uniform() < 0.7
        while tm < n / SR:
            if on:
                put1(y, step(r, surface, shoe, g * r.uniform(0.7, 1.0)), tm)
            tm += per * r.uniform(0.95, 1.05)
            if r.uniform() < 0.04:
                on = not on
    return lp(y, 3500, 1)


# ================================================================ wood, metal, doors
def creak(r, dur=0.5, rate0=90.0, rate1=150.0, modes=((310, 12, 1.0), (620, 10, 0.6), (1150, 8, 0.3)), g=1.0, jitter=0.2):
    """stick-slip creak (wood / leather / spring): a pulse train at a gliding rate through resonances"""
    n = ns(dur)
    t = np.arange(n) / SR
    rate = (rate0 + (rate1 - rate0) * t / dur) * (1 + jitter * 0.5 * smooth_noise(n, r, 8.0))
    ph = np.cumsum(rate) / SR
    pulses = (np.diff(np.floor(ph), prepend=0) > 0).astype(float) * r.uniform(0.4, 1.0, n)
    y = sum(reson(pulses, f * r.uniform(0.95, 1.05), q) * a for f, q, a in modes)
    y = y / (np.max(np.abs(y)) + 1e-9)                     # peak-normalised: g is the level next to other parts
    return fades(y * np.sin(np.pi * t / dur) ** 0.8 * g, 0.01, 0.04)


def hinge(r, dur=0.8, f0=520.0, heavy=0.0, g=1.0):
    """a door hinge: metallic stick-slip squeal gliding in pitch (+ a groaning low part when heavy)"""
    y = creak(r, dur, r.uniform(160, 220), r.uniform(240, 330), ((f0, 22, 1.0), (f0 * 2.03, 18, 0.5), (f0 * 3.1, 14, 0.25)), 1.0, 0.35)
    if heavy:
        y += creak(r, dur, 45, 70, ((160, 8, 1.0), (330, 8, 0.5)), 0.8 * heavy, 0.3)
    return y * g


def knock(r, g=1.0, door="wood"):
    """one knuckle knock on a wooden door (anchor = 0): a hard knuckle click + the panel's hollow ring (~100 ms body)"""
    d = 0.35
    t = tt(d)
    n = len(t)
    y = modal(d, [(r.uniform(105, 125), 1.0, 0.09), (r.uniform(240, 280), 0.85, 0.06), (r.uniform(480, 560), 0.5, 0.035), (r.uniform(950, 1150), 0.25, 0.015),
                  (r.uniform(1900, 2300), 0.1, 0.006)], r)
    y *= np.clip(t / 0.0008, 0, 1)
    y += bp(r.standard_normal(n), 900, 4500, 1) * np.exp(-t / 0.003) * 0.5
    y += lp(r.standard_normal(n), 350, 2) * np.exp(-t / 0.015) * 0.6
    return fades(y * g, 0.0003, 0.05)


def knob_rattle(r, dur=0.7, g=1.0):
    """a brass knob turned hard against a locked latch: metallic rattles, latch knocks, the door shaking in the frame"""
    n = ns(dur)
    y = np.zeros(n)
    tm = 0.0
    k = 0
    while tm < dur - 0.06:
        a = r.uniform(0.5, 1.0) * (1 - 0.4 * tm / dur)
        clk = modal(0.07, [(r.uniform(1900, 2500), 0.6, 0.012), (r.uniform(3800, 4600), 0.35, 0.007), (r.uniform(6100, 7000), 0.2, 0.004)], r)
        clk += bp(r.standard_normal(ns(0.07)), 1500, 7000, 1) * np.exp(-tt(0.07) / 0.004) * 0.4
        put1(y, clk * a, tm)
        if k % 2 == 0:
            put1(y, knock(r, 0.35 * a), tm + 0.004)
        tm += r.uniform(0.06, 0.11)
        k += 1
    return fades(y * g, 0.001, 0.04)


def key_turn(r, g=1.0):
    """a key slid into an old lock and turned: scrape, two tumbler clicks, the bolt clunking back (anchor = the clunk)"""
    pre = 0.45
    n = ns(pre + 0.4)
    y = np.zeros(n)
    sc = bp(colored(ns(0.18), r, 0.3), 2500, 8000, 1) * np.sin(np.pi * np.linspace(0, 1, ns(0.18))) * 0.25
    put1(y, sc, 0.0)
    for tm in (0.22, 0.33):
        put1(y, modal(0.05, [(r.uniform(3000, 3800), 0.5, 0.006), (r.uniform(5800, 6800), 0.3, 0.004)], r) * 0.6, tm)
    cl = modal(0.25, [(r.uniform(800, 950), 0.6, 0.03), (r.uniform(1900, 2300), 0.4, 0.02), (r.uniform(3400, 3900), 0.25, 0.012)], r)
    cl += lp(r.standard_normal(ns(0.25)), 500, 2) * np.exp(-tt(0.25) / 0.015) * 0.8
    put1(y, cl, pre)
    put1(y, knock(r, 0.3), pre + 0.003)
    return fades(y * g, 0.002, 0.05), pre


def latch(r, g=1.0):
    """a door latch clicking (anchor = 0)"""
    y = modal(0.12, [(r.uniform(1400, 1700), 0.6, 0.015), (r.uniform(3100, 3600), 0.35, 0.008)], r)
    y += lp(r.standard_normal(ns(0.12)), 600, 2) * np.exp(-tt(0.12) / 0.01) * 0.5
    return fades(y * g, 0.0005, 0.03)


def door_open(r, dur=1.0, f0=520.0, heavy=0.0, g=1.0):
    """latch click, the hinge creaking as the door swings, the air of the swing (anchor = 0 = the latch)"""
    n = ns(dur + 0.3)
    y = np.zeros(n)
    put1(y, latch(r, 0.8), 0.0)
    put1(y, hinge(r, dur * 0.85, f0, heavy, 0.5), 0.06)
    air = bp(colored(ns(dur), r, 1.0), 120, 900, 1) * np.sin(np.pi * np.linspace(0, 1, ns(dur))) ** 2 * 0.5
    put1(y, air, 0.05)
    return fades(y * g, 0.001, 0.08)


def door_close(r, g=1.0, heavy=0.5):
    """a door shutting: air push, a wooden slam / thud and the latch (anchor = the thud)"""
    pre = 0.18
    n = ns(pre + 0.6)
    y = np.zeros(n)
    air = lp(colored(ns(pre), r, 1.2), 600, 1) * np.linspace(0, 1, ns(pre)) ** 2 * 0.4
    put1(y, air, 0.0)
    t = tt(0.6)
    th = resbank(lp(np.r_[1.0, np.zeros(len(t) - 1)], 900, 1), [(r.uniform(70, 90), 6, 1.0), (r.uniform(150, 190), 8, 0.6), (r.uniform(330, 400), 8, 0.3)]) * 8.0 * (0.6 + heavy)
    th += lp(r.standard_normal(len(t)), 250, 2) * np.exp(-t / 0.03) * 1.2
    put1(y, th, pre)
    put1(y, latch(r, 0.6), pre + 0.01)
    return fades(y * g, 0.002, 0.1), pre


def switch_click(r, g=1.0):
    """a 1910s brass lamp switch: a firm two-stage clack"""
    n = ns(0.15)
    y = np.zeros(n)
    put1(y, modal(0.06, [(r.uniform(2000, 2400), 0.8, 0.008), (r.uniform(4300, 5000), 0.4, 0.005)], r), 0.0)
    put1(y, modal(0.06, [(r.uniform(1300, 1600), 0.6, 0.01), (r.uniform(3300, 3800), 0.3, 0.006)], r), 0.018)
    y += lp(r.standard_normal(n), 700, 2) * np.exp(-tt(0.15) / 0.01) * 0.4
    return fades(y * g, 0.0003, 0.03)


def clock_ticks(n, r, rate=1.0, f=(2300.0, 1900.0)):
    """a wall clock: tick-tock (alternating), wooden case resonance; mono"""
    y = np.zeros(n)
    tm, k = r.uniform(0, 1 / rate), 0
    while tm < n / SR - 0.05:
        c = modal(0.05, [(f[k % 2] * r.uniform(0.98, 1.02), 0.7, 0.004), (f[k % 2] * 2.3, 0.3, 0.003)], r)
        c += reson(np.r_[1.0, np.zeros(ns(0.05) - 1)], 700, 6) * 0.5
        put1(y, c * (1.0 if k % 2 == 0 else 0.8), tm)
        tm += 1 / rate
        k += 1
    return y


def lamp_hum(n, r, f=50.0):
    """an old filament lamp / transformer hum (mono, very soft)"""
    t = np.arange(n) / SR
    y = 0.5 * np.sin(TAU * 2 * f * t) + 0.25 * np.sin(TAU * 4 * f * t + 0.5) + 0.1 * np.sin(TAU * 6 * f * t + 1.1)
    y += 0.04 * bp(r.standard_normal(n), 3000, 7000, 1)
    return y * (1 + 0.08 * smooth_noise(n, r, 0.7))


# ================================================================ the theft: stool, frame, hooks
def stool_step(r, g=1.0):
    """stepping up on a wooden step stool: a creak and a knock of the legs on the parquet (anchor = the knock)"""
    pre = 0.12
    n = ns(pre + 0.5)
    y = np.zeros(n)
    put1(y, step(r, "wood", "leather", 0.8), pre)
    put1(y, creak(r, 0.32, 110, 70, ((260, 10, 1.0), (540, 9, 0.5), (980, 8, 0.25)), 0.6), pre + 0.02)
    return fades(y * g, 0.002, 0.05), pre


def frame_lift(r, dur=0.9, g=1.0):
    """the heavy gilt frame lifting off its iron hooks: wood creak of the frame, hook wires scraping, a small rattle"""
    n = ns(dur)
    t = np.arange(n) / SR
    e = np.sin(np.pi * t / dur) ** 0.7
    y = creak(r, dur, 50, 90, ((180, 7, 1.0), (420, 9, 0.6), (900, 9, 0.3)), 0.7)
    sc = bp(colored(n, r, 0.2), 2500, 9000, 1) * (0.5 + 0.5 * smooth_noise(n, r, 14.0)) ** 2 * e * 0.25
    return fades(y + sc, 0.01, 0.05) * g


def hooks_free(r, g=1.0):
    """the frame comes free of the four hooks: two metallic clinks / knocks + a wooden tick (anchor = first clink)"""
    n = ns(0.5)
    y = np.zeros(n)
    for k, tm in enumerate((0.0, r.uniform(0.04, 0.08), r.uniform(0.11, 0.16))):
        c = modal(0.25, [(r.uniform(900, 1200), 0.6, 0.05), (r.uniform(2600, 3100), 0.4, 0.03), (r.uniform(4700, 5400), 0.2, 0.015)], r)
        put1(y, c * (1.0 - 0.25 * k), tm)
    put1(y, knock(r, 0.4), 0.02)
    return fades(y * g, 0.0005, 0.06)


def smock_wrap(r, dur=0.8, g=1.0):
    """a heavy cotton work coat wrapped round the panel / pulled shut"""
    return addm(cloth(r, dur, 0.9, 0.9, 0.6), cloth(r, dur * 0.6, 0.5, 1.2, 0.2)) * g


def painting_thump(r, g=1.0):
    """the wooden panel set down / bumping against the body (soft woody knock)"""
    return knock(r, 0.6) * g + lp(r.standard_normal(ns(0.3)), 400, 2) * np.exp(-tt(0.3) / 0.02) * 0.4 * g


# ================================================================ birds, horses, the 1911 street
def sparrow(r, g=1.0):
    """a house sparrow 'chirp' (1-3 quick notes)"""
    out = np.zeros(ns(0.6))
    tm = 0.0
    for k in range(int(r.integers(1, 4))):
        d = r.uniform(0.04, 0.09)
        t = tt(d)
        f0 = r.uniform(3200, 4800)
        f = f0 * (1 + 0.25 * np.sin(np.pi * t / d)) * (1 - 0.15 * t / d)
        y = (np.sin(phase(f)) + 0.3 * np.sin(2 * phase(f))) * np.sin(np.pi * t / d) ** 1.5
        put1(out, y * r.uniform(0.6, 1.0), tm)
        tm += d + r.uniform(0.03, 0.08)
    return out * g


def sparrows(n, r, rate=1.2, far=1.0):
    """sparrows chirping round the street (stereo)"""
    out = np.zeros((2, n))
    tm = r.uniform(0, 0.5)
    while tm < n / SR - 0.6:
        place(out, pan(lp(sparrow(r, r.uniform(0.3, 1.0)), 9000 / far, 1), r.uniform(-0.9, 0.9)), tm)
        tm += r.exponential(1 / rate) + 0.08
    return out


def coo(r, g=1.0):
    """a pigeon's coo ('hoo-hroo-hoo'): a low breathy formant tone with a throaty roll"""
    d = r.uniform(0.7, 1.1)
    n = ns(d)
    t = np.arange(n) / SR
    seg = [(0, 0.28), (0.3, 0.68), (0.72, 1.0)]
    y = np.zeros(n)
    f0 = r.uniform(240, 300)
    for a, b in seg:
        m = (t >= a * d) & (t < b * d)
        u = (t[m] - a * d) / ((b - a) * d)
        f = f0 * (1 + 0.18 * np.sin(np.pi * u)) * (0.95 if a > 0.6 else 1.0)
        ph = np.cumsum(f) / SR * TAU
        roll = 1 + 0.5 * np.sin(TAU * 32 * t[m]) if a > 0.25 and a < 0.7 else 1
        y[m] += (np.sin(ph) + 0.25 * np.sin(2 * ph) + 0.08 * np.sin(3 * ph)) * np.sin(np.pi * u) ** 1.2 * roll
    y += 0.05 * lp(r.standard_normal(n), 1200, 1) * (np.abs(y) > 0.05)
    return lp(y, 1800, 2) * g


def wings(r, dur=0.8, g=1.0, rate=9.0):
    """a pigeon taking off / fluttering: soft rapid feather flaps"""
    n = ns(dur)
    t = np.arange(n) / SR
    k = np.arange(int(dur * rate))
    y = np.zeros(n)
    for j in k:
        tm = j / rate * r.uniform(0.95, 1.05)
        fl = bp(r.standard_normal(ns(0.07)), 400, 3000, 1) * np.sin(np.pi * np.linspace(0, 1, ns(0.07))) ** 2
        put1(y, fl * (1 - 0.6 * tm / dur), tm)
    return fades(y * g, 0.005, 0.05)


def hoof(r, surface="cobble", g=1.0):
    """one horseshoe on stone: a hard hollow clop with iron ring"""
    d = 0.2
    t = tt(d)
    n = len(t)
    imp = np.r_[1.0, np.zeros(n - 1)]
    y = resbank(lp(imp, 3500, 1), [(r.uniform(650, 850), 10, 1.0), (r.uniform(1300, 1600), 12, 0.6), (r.uniform(2400, 2900), 12, 0.35)]) * 4.0
    y += modal(d, [(r.uniform(3000, 3600), 0.15, 0.03), (r.uniform(5200, 5800), 0.08, 0.02)], r) * (1.0 if surface == "cobble" else 0.4)
    y += bp(r.standard_normal(n), 1500, 6000, 1) * np.exp(-t / 0.002) * 0.6
    if surface in ("gravel", "earth"):
        y = lp(y, 2500, 1) * 0.6 + texture(n, r, 600 * np.exp(-t / 0.05), [grain(r, 0.003, 800, 5000, 0.0008) for _ in range(4)], sigma=0.5) * 0.3
    return fades(y * g, 0.0003, 0.04)


def horse_walk(r, dur, rate=1.9, surface="cobble", g=1.0, jingle=0.0):
    """a horse walking (4-beat: clip-clop pairs), optional harness jingle; mono"""
    n = ns(dur)
    y = np.zeros(n)
    tm = r.uniform(0, 0.3)
    per = 1 / rate
    while tm < dur - 0.2:
        for off, a in ((0.0, 1.0), (0.13 * per, 0.6), (0.5 * per, 0.9), (0.63 * per, 0.55)):
            put1(y, hoof(r, surface, a * r.uniform(0.7, 1.0)), tm + off + r.uniform(-0.01, 0.01))
        if jingle and r.uniform() < 0.6:
            put1(y, jingle_bells(r, 0.25) * jingle, tm + r.uniform(0, per))
        tm += per * r.uniform(0.97, 1.03)
    return y * g


def jingle_bells(r, dur=0.3):
    """harness bells / buckles shaking"""
    n = ns(dur)
    y = np.zeros(n)
    for k in range(int(r.integers(2, 5))):
        put1(y, modal(0.2, [(r.uniform(2800, 3400), 0.5, 0.04), (r.uniform(6900, 7600), 0.25, 0.02)], r) * r.uniform(0.3, 1.0), r.uniform(0, dur * 0.7))
    return y


def wheels_cobbles(n, r, k=1.0):
    """iron-rimmed carriage wheels rolling over cobbles: a bumpy low rumble with stone knocks + wooden creaks; mono"""
    t = np.arange(n) / SR
    bumps = texture(n, r, 28.0, [lp(np.r_[1.0, np.zeros(ns(0.04) - 1)], 700, 1) for _ in range(2)], sigma=0.6)
    y = resbank(bumps, [(90, 4, 1.0), (210, 5, 0.6), (480, 6, 0.3)]) * 2.0
    y += lp(colored(n, r, 1.5), 260, 2) * 0.5 * (1 + 0.3 * smooth_noise(n, r, 3.0))
    y += 0.15 * creak(r, n / SR, 60, 70, ((380, 9, 1.0), (760, 9, 0.4)), 1.0, 0.6) * (smooth_noise(n, r, 0.6) > 0.3)
    return y * k


def street_1911(n, r, busy=1.0, birds=1.0, far=1.0):
    """a Paris street, 1911 morning / day (stereo): far horses and carriages passing on the cobbles (each a slow pan),
    harness bells, a low city murmur, the odd far call, sparrows"""
    out = np.zeros((2, n))
    tm = r.uniform(-2, 1)
    while tm < n / SR:
        d = r.uniform(4.0, 8.0)
        m = ns(d)
        x = horse_walk(r, d, r.uniform(1.6, 2.3), "cobble", 1.0, 0.4) + wheels_cobbles(m, r, r.uniform(0.6, 1.2))
        x = lp(x, r.uniform(2200, 4500) / far, 1) * np.sin(np.pi * np.linspace(0, 1, m)) ** 1.5 * r.uniform(0.3, 0.8)
        p0 = r.choice([-1, 1]) * r.uniform(0.5, 0.9)
        place(out, pan_t(x, np.linspace(p0, -p0 * 0.6, m)), tm)
        tm += r.exponential(4.5 / busy) + 1.5
    out += babble(n, r, 6, far=2.6 * far, rate=0.8) * 0.35 * busy
    city = lp(stereo_noise(n, r, 1.6, 0.4), 500, 2) * 0.25
    out += city
    if birds:
        out += sparrows(n, r, 1.1 * birds, far) * 0.5
    return out


# ================================================================ voices: crowds, breaths
def _phrase(r, dur, f0, excite=0.0, breath=0.12):
    """one wordless phrase of a murmuring voice: syllables (vowel changes, pitch contour, amplitude bumps)"""
    n = ns(dur)
    t = np.arange(n) / SR
    k = max(2, int(dur / r.uniform(0.11, 0.2)))
    vt = np.linspace(0, dur, k)
    vw = [(x, r.choice(list("aoeiu"))) for x in vt]
    f0p = [(0, f0 * r.uniform(0.95, 1.1)), (dur * 0.4, f0 * (1.12 + 0.25 * excite) * r.uniform(0.95, 1.05)), (dur, f0 * r.uniform(0.8, 0.92))]
    v = formant_voice(r, dur, f0p, vw, breath, 0.02)
    syl = np.clip(0.4 + 0.6 * np.sin(np.pi * np.interp(t, vt, np.arange(k)) + r.uniform(0, 1)) ** 2, 0, 1)
    return v * syl * np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 0.5


def babble(n, r, voices=10, far=1.0, rate=1.0, excite=0.0, wide=1.0):
    """crowd murmur: `voices` wordless talkers (men / women), phrases with pauses; far darkens + blurs; stereo"""
    out = np.zeros((2, n))
    for v in range(voices):
        f0 = r.uniform(95, 140) if v % 2 == 0 else r.uniform(175, 245)
        x = np.zeros(n)
        tm = r.uniform(-0.5, 1.0)
        while tm < n / SR:
            d = r.uniform(0.6, 2.2)
            put1(x, _phrase(r, d, f0 * (1 + 0.2 * excite), excite) * r.uniform(0.5, 1.0), tm)
            tm += d + r.exponential(0.9 / rate) + 0.1
        x = lp(hp(x, 140, 1), 4200 / far, 2 if far > 1.5 else 1)
        out += pan(x, r.uniform(-0.85, 0.85) * wide)
    return out / np.sqrt(voices)


def gasp(r, g=1.0, f0=None):
    """one person's sharp intake of breath ('hah!') (anchor = 0)"""
    d = r.uniform(0.3, 0.5)
    n = ns(d)
    t = np.arange(n) / SR
    e = np.clip(t / 0.04, 0, 1) * np.exp(-np.maximum(t - 0.05, 0) / (d * 0.4))
    v = r.choice(["a", "o"])
    nz = colored(n, r, 0.3)
    F = VOWELS[v]
    y = sum(a * reson(nz, f, f / bw) for f, a, bw in ((F[0], 1.0, 120), (F[1], 0.6, 160), (F[2], 0.3, 250)))
    if f0:
        y += 0.15 * formant_voice(r, d, [(0, f0), (d, f0 * 1.2)], [(0, v), (d, v)], 0.05) * np.exp(-t / 0.1)
    return fades(hp(y, 300, 1) * e * g, 0.003, 0.05)


def crowd_gasp(r, people=14, spread=0.25, g=1.0):
    """a crowd gasping as one (anchor = the first gasps)"""
    n = ns(spread + 0.7)
    out = np.zeros((2, n))
    for k in range(people):
        place(out, pan(gasp(r, r.uniform(0.4, 1.0), r.uniform(120, 260) if r.uniform() < 0.4 else None), r.uniform(-0.9, 0.9)), abs(r.normal(0, spread / 2)))
    return out * g


def breath(r, kind="exhale", g=1.0):
    """a soft human breath: exhale (relief), inhale, sniff (a tear), yawn (wide 'aah', breathy)"""
    if kind == "sniff":
        n = ns(0.5)
        y = np.zeros(n)
        for tm in (0.0, 0.16):
            s = bp(colored(ns(0.12), r, 0.2), 2000, 7000, 1) * np.sin(np.pi * np.linspace(0, 1, ns(0.12))) ** 2
            put1(y, s, tm)
        return y * g
    d = {"exhale": 0.9, "inhale": 0.6, "yawn": 1.4}[kind]
    n = ns(d)
    t = np.arange(n) / SR
    e = np.sin(np.pi * np.clip(t / d, 0, 1)) ** (1.5 if kind != "inhale" else 0.8)
    if kind == "exhale":
        e = np.clip(t / 0.08, 0, 1) * np.exp(-t / (d * 0.45))
    nz = colored(n, r, 0.6)
    v = {"exhale": "o", "inhale": "e", "yawn": "a"}[kind]
    F = VOWELS[v]
    y = sum(a * reson(nz, f, max(1.5, f / bw)) for f, a, bw in ((F[0], 1.0, 200), (F[1], 0.5, 300), (F[2], 0.2, 400)))
    if kind == "yawn":
        y += 0.35 * formant_voice(r, d, [(0, 150), (d * 0.3, 210), (d * 0.8, 130), (d, 110)], [(0, "a"), (d * 0.6, "a"), (d, "o")], 0.3) * np.sin(np.pi * t / d) ** 2
    return fades(hp(y, 250, 1) * e * g, 0.01, 0.1)


# ================================================================ the attic, the trunk, candles
def pigeons(n, r, rate=0.35, flaps=0.06):
    """pigeons on the roof outside: coos now and then, an occasional flutter (stereo)"""
    out = np.zeros((2, n))
    tm = r.uniform(0, 1.5)
    while tm < n / SR - 1.2:
        x = coo(r, r.uniform(0.5, 1.0))
        if r.uniform() < 0.4:
            x = addm(x, np.r_[np.zeros(ns(0.9)), coo(r, r.uniform(0.4, 0.8))])
        place(out, pan(x, r.uniform(-0.8, 0.8)), tm)
        tm += r.exponential(1 / rate) + 0.8
    tm = r.uniform(1, 5)
    while tm < n / SR - 1:
        if r.uniform() < 0.6:
            place(out, pan(wings(r, r.uniform(0.5, 1.0), 0.5), r.uniform(-0.8, 0.8)), tm)
        tm += r.exponential(1 / max(flaps, 1e-3))
    return out


def roof_creaks(n, r, rate=0.25):
    """old roof timbers settling: slow low creaks (mono)"""
    y = np.zeros(n)
    tm = r.uniform(0, 2)
    while tm < n / SR - 1:
        d = r.uniform(0.35, 0.9)
        put1(y, creak(r, d, r.uniform(30, 55), r.uniform(45, 80), ((r.uniform(180, 260), 9, 1.0), (r.uniform(420, 560), 9, 0.5)), r.uniform(0.3, 1.0), 0.5), tm)
        tm += r.exponential(1 / rate) + 0.5
    return y


def candle_bed(n, r):
    """a candle flame: the faintest flutter and the odd soft tick of the wick (mono)"""
    fl = lp(colored(n, r, 1.0), 500, 2) * (0.6 + 0.4 * smooth_noise(n, r, 3.0)) * 0.4
    tk = texture(n, r, 0.8, [ring(r, 0.01, [r.uniform(2500, 5000)], 0.001, 1.0) for _ in range(3)], sigma=0.5) * 0.15
    return fl + tk


def flame_up(r, g=1.0):
    """the candle flame coming up: a soft 'fwip' of air and a little flutter (anchor = 0.08)"""
    n = ns(0.7)
    t = np.arange(n) / SR
    e = np.clip(t / 0.08, 0, 1) ** 2 * np.exp(-np.maximum(t - 0.08, 0) / 0.2)
    y = _band_sweep(n, r, 300 + 900 * e, 0.8, 1.0) * e
    y += lp(colored(n, r, 1.2), 400, 2) * e * 0.5
    return fades(y * g, 0.005, 0.1), 0.08


def lid_open(r, dur=0.6, g=1.0):
    """the trunk lid: a dry hinge creak, a woody groan, the lid's weight (anchor = 0)"""
    y = creak(r, dur, 70, 40, ((r.uniform(400, 480), 12, 1.0), (r.uniform(900, 1050), 10, 0.5), (r.uniform(1900, 2200), 9, 0.2)), 0.8, 0.4)
    y = addm(y, creak(r, dur * 0.8, 30, 45, ((150, 7, 1.0), (300, 8, 0.5)), 0.6))
    y = addm(y, lp(r.standard_normal(ns(0.2)), 300, 2) * np.exp(-tt(0.2) / 0.04) * 0.5)
    return y * g


def board_lift(r, dur=0.6, g=1.0):
    """the false bottom lifted out: a board scraping against the trunk sides, a knock as it frees (anchor = 0)"""
    n = ns(dur + 0.3)
    y = np.zeros(n)
    sc = bp(colored(ns(dur), r, 0.6), 500, 3500, 1) * (0.5 + 0.5 * smooth_noise(ns(dur), r, 10.0)) ** 2 * np.sin(np.pi * np.linspace(0, 1, ns(dur)))
    put1(y, sc * 0.4, 0.0)
    put1(y, creak(r, dur * 0.7, 80, 120, ((300, 10, 1.0), (700, 9, 0.4)), 0.4), 0.05)
    put1(y, knock(r, 0.5), dur * 0.45)
    return fades(y * g, 0.004, 0.06)


def lid_slam(r, g=1.0):
    """the trunk lid slammed shut: a hard wooden bang with the box resonating + hasp rattle (anchor = the bang)"""
    pre = 0.1
    n = ns(pre + 0.8)
    y = np.zeros(n)
    put1(y, lp(colored(ns(pre), r, 1.0), 900, 1) * np.linspace(0, 1, ns(pre)) ** 2 * 0.3, 0.0)
    t = tt(0.8)
    imp = np.r_[1.0, np.zeros(len(t) - 1)]
    b = resbank(lp(imp, 2500, 1), [(r.uniform(95, 115), 7, 1.0), (r.uniform(210, 240), 9, 0.8), (r.uniform(430, 480), 9, 0.5), (r.uniform(900, 1000), 8, 0.25)]) * 9
    b += bp(r.standard_normal(len(t)), 600, 5000, 1) * np.exp(-t / 0.006) * 1.2 + lp(r.standard_normal(len(t)), 200, 2) * np.exp(-t / 0.04) * 1.5
    put1(y, b, pre)
    put1(y, jingle_bells(r, 0.2) * 0.25, pre + 0.02)
    return fades(y * g, 0.002, 0.1), pre


def film_crackle(n, r, k=1.0):
    """old film / memory texture: sparse crackles + a soft hiss (stereo)"""
    hiss = hp(stereo_noise(n, r, 0.3, 0.6), 3000, 1) * 0.05
    cr = texture(n, r, 7.0, [ring(r, 0.004, [r.uniform(1500, 6000)], 0.0006, 1.5) for _ in range(5)], sigma=0.6) * 0.12
    pops = texture(n, r, 0.8, [lp(np.r_[1.0, np.zeros(ns(0.02) - 1)], 900, 1) * 3 for _ in range(2)], sigma=0.5) * 0.15
    return (hiss + st(cr + pops)) * k


def memory_fx(x, r, wow=0.0025):
    """sepia memory: narrower band, a gentle tape wow, softened highs"""
    x = st(x)
    n = x.shape[1]
    t = np.arange(n) / SR
    d = (wow * SR) * (0.5 + 0.5 * np.sin(TAU * 0.7 * t))
    idx = np.clip(np.arange(n) - d, 0, n - 1)
    y = np.stack([np.interp(idx, np.arange(n), x[c]) for c in range(2)])
    return lp(hp(y, 220, 1), 3800, 2)


def glass_clink(r, g=1.0, big=False):
    """a glass pane touching / clinking (anchor = 0)"""
    f0 = r.uniform(1700, 2300) * (0.6 if big else 1.0)
    y = modal(0.6 if big else 0.35, [(f0, 0.7, 0.12), (f0 * 2.32, 0.45, 0.08), (f0 * 3.9, 0.3, 0.05), (f0 * 5.6, 0.15, 0.03)], r)
    y += bp(r.standard_normal(ns(0.35 if not big else 0.6)), 3000, 9000, 1) * np.exp(-tt(0.35 if not big else 0.6) / 0.002) * 0.4
    return fades(y * g, 0.0003, 0.05)


def glass_slide(r, dur=0.8, g=1.0):
    """a heavy glass case slid along wood: a smooth hum-like scrape with small chatters"""
    n = ns(dur)
    t = np.arange(n) / SR
    e = np.sin(np.pi * t / dur) ** 0.8
    y = bp(colored(n, r, 0.4), 800, 5000, 1) * e * 0.3
    y += creak(r, dur, 140, 180, ((r.uniform(1100, 1300), 20, 1.0), (r.uniform(2500, 2800), 16, 0.4)), 0.25, 0.3)
    return fades(y * g, 0.01, 0.05)


# ================================================================ the trip: train, Alps, Florence, the hotel
def train_bed(n, r, speed=1.0, far=1.0):
    """a steam train crossing a viaduct, seen from far across a valley (stereo): exhaust chuffs, rail-joint clacks
    (double, from the bogies), the rolling rumble, a little steam hiss"""
    t = np.arange(n) / SR
    rate = 4.6 * speed
    ph = np.cumsum(np.full(n, rate)) / SR
    k = np.floor(ph)
    u = ph - k
    acc = np.where(k % 4 == 0, 1.0, np.where(k % 2 == 0, 0.75, 0.55))
    chuff_env = np.exp(-u / 0.32) * acc
    ch = bp(colored(n, r, 0.8), 150, 1800, 1) * chuff_env * 0.9
    ch += lp(colored(n, r, 1.4), 220, 2) * chuff_env * 0.6
    y = ch
    cl = np.zeros(n)
    tm = 0.2
    while tm < n / SR:
        for off in (0.0, 0.09, 0.55, 0.64):
            put1(cl, addm(knock(r, 0.5) * r.uniform(0.6, 1.0), modal(0.08, [(r.uniform(1800, 2400), 0.2, 0.02)], r)), tm + off)
        tm += 1.05 / speed
    y += lp(cl, 2500, 1) * 0.6
    y += lp(colored(n, r, 1.6), 160, 2) * 0.7
    y += hp(colored(n, r, 0.2), 3500, 1) * 0.06 * (0.6 + 0.4 * smooth_noise(n, r, 1.0))
    y = lp(y, 5000 / far, 1)
    return widen(y, r, 13, 0.6)


def steam_whistle(r, dur=1.3, f0=520.0):
    """a steam locomotive whistle: two-chord breathy pipe, swell and fall"""
    n = ns(dur)
    t = np.arange(n) / SR
    e = np.clip(t / 0.12, 0, 1) * np.clip((dur - t) / 0.35, 0, 1)
    y = np.zeros(n)
    for f, a in ((f0, 1.0), (f0 * 1.26, 0.8), (f0 * 1.5, 0.6)):
        ff = f * (1 + 0.004 * smooth_noise(n, r, 5.0)) * (1 - 0.02 * (t / dur) ** 2)
        tone = sum(np.sin(k * phase(ff)) / k ** 1.8 for k in range(1, 5))
        y += a * tone
    y += 0.4 * bp(colored(n, r, 0.3), f0 * 0.8, f0 * 6, 1)
    return fades(y * e, 0.01, 0.1)


def alpine_wind(n, r, k=1.0, whistle=0.3):
    """mountain wind: broad gusts, a thin whistle over the ridges (stereo)"""
    g = np.clip(0.55 + 0.45 * smooth_noise(n, r, 0.18), 0.1, 1.2) * k
    out = lp(stereo_noise(n, r, 1.5, 0.2), 1100, 1) * 0.5 * g[None, :]
    out += bp(stereo_noise(n, r, 0.8, 0.2), 900, 3500, 1) * 0.1 * g[None, :] ** 2
    if whistle:
        fw = 900 * 2 ** (0.6 * smooth_noise(n, r, 0.12))
        wh = _band_sweep(n, r, fw, 0.08, 0.5, 2048) * g ** 2 * whistle
        out += pan(wh, 0.3) * 0.5
    return out


def mule_bell(r, g=1.0):
    """a small iron mule bell (clank, inharmonic) (anchor = 0)"""
    f0 = r.uniform(780, 900)
    y = modal(0.5, [(f0, 0.7, 0.12), (f0 * 1.52, 0.5, 0.08), (f0 * 2.21, 0.4, 0.06), (f0 * 3.07, 0.25, 0.04)], r)
    y += bp(r.standard_normal(ns(0.5)), 1500, 5000, 1) * np.exp(-tt(0.5) / 0.002) * 0.3
    return fades(y * g, 0.0005, 0.05)


def staff_tap(r, g=1.0):
    """a wooden walking staff tapping the stone road"""
    return addm(knock(r, 0.5), modal(0.1, [(r.uniform(1200, 1600), 0.3, 0.015)], r)) * g


def church_bell(r, f0=220.0, g=1.0, dur=5.0):
    """a big church bell stroke: hum, prime, tierce (minor third), quint, nominal + long beating decay (anchor = 0)"""
    t = tt(dur)
    parts = [(0.5, 0.5, 3.5), (1.0, 0.8, 2.5), (1.19, 0.6, 2.0), (1.5, 0.35, 1.6), (2.0, 0.7, 1.4), (2.5, 0.25, 0.9), (2.67, 0.2, 0.8), (3.0, 0.15, 0.6), (4.0, 0.1, 0.4)]
    y = np.zeros(len(t))
    for m, a, tau in parts:
        f = f0 * m
        y += a * np.exp(-t / tau) * (np.sin(TAU * f * t + r.uniform(0, TAU)) + 0.3 * np.sin(TAU * (f + r.uniform(0.6, 1.5)) * t))
    y += bp(r.standard_normal(len(t)), 800, 4000, 1) * np.exp(-t / 0.004) * 0.3
    return fades(y * g, 0.0005, 0.3)


def swift(r, g=1.0):
    """a common swift's thin screaming trill (a passing 'srriii')"""
    d = r.uniform(0.35, 0.7)
    n = ns(d)
    t = np.arange(n) / SR
    f = r.uniform(5200, 6800) * (1 + 0.06 * np.sin(TAU * r.uniform(40, 60) * t)) * (1 - 0.08 * t / d)
    y = np.sin(phase(f)) * (0.6 + 0.4 * np.abs(np.sin(TAU * r.uniform(25, 35) * t))) * np.sin(np.pi * t / d) ** 1.4
    return y * g


def florence_street(n, r, k=1.0, bells_at=(), far=1.6):
    """Florence through an open window (stereo): swifts racing past, a far street murmur, a cart, distant church bells"""
    out = babble(n, r, 6, far=far * 1.8, rate=0.9) * 0.4
    tm = r.uniform(0, 1)
    while tm < n / SR - 0.8:
        p0 = r.uniform(-1, 1)
        x = swift(r, r.uniform(0.15, 0.5))
        place(out, pan_t(lp(x, 9000, 1), np.linspace(p0, -p0, len(x))), tm)
        tm += r.exponential(0.9) + 0.15
    m = n
    cart = lp(horse_walk(r, n / SR, 1.7, "cobble", 0.4) + wheels_cobbles(m, r, 0.5), 2200, 1) * 0.25 * np.clip(0.5 + 0.5 * smooth_noise(n, r, 0.1), 0, 1)
    out += pan(cart, -0.4)
    for tb, f0 in bells_at:
        place(out, pan(lp(church_bell(r, f0, 0.5), 2500, 1), r.uniform(-0.3, 0.5)), tb)
    out += lp(stereo_noise(n, r, 1.6, 0.4), 450, 2) * 0.2
    return out * k


def bed_creak(r, dur=0.5, g=1.0, springs=1.0):
    """an old iron hotel bed: coil spring squeaks + a woody frame groan"""
    y = creak(r, dur, r.uniform(25, 40), r.uniform(40, 60), ((r.uniform(1800, 2300), 25, 0.6 * springs), (r.uniform(3600, 4200), 20, 0.3 * springs)), 1.0, 0.5)
    y = addm(y, creak(r, dur, 50, 70, ((r.uniform(200, 260), 9, 1.0), (r.uniform(450, 520), 9, 0.4)), 0.8, 0.4))
    return y * g


def magnifier(r, g=1.0):
    """a brass-rimmed magnifier picked up / brought close: a small glass-and-metal tick + a soft hand rustle"""
    y = modal(0.15, [(r.uniform(2600, 3000), 0.4, 0.02), (r.uniform(5500, 6200), 0.25, 0.012)], r)
    return addm(y, cloth(r, 0.35, 0.25, 1.1)) * g


def canvas_lift(r, dur=0.8, g=1.0):
    """the painting lifted off the bed: silk cloth sliding, the wooden panel's weight, a soft knock (anchor = 0)"""
    n = ns(dur)
    y = np.zeros(n)
    put1(y, cloth(r, dur, 0.6, 1.3, 0.0), 0.0)
    put1(y, knock(r, 0.25), dur * 0.3)
    put1(y, creak(r, dur * 0.5, 50, 70, ((200, 8, 1.0), (450, 8, 0.4)), 0.3), 0.1)
    return y * g


def corridor_steps(r, count=4, per=0.55, surface="wood", g=1.0):
    """footsteps approaching outside a closed door (muffled, getting louder) (anchor = 0)"""
    n = ns(count * per + 0.4)
    y = np.zeros(n)
    for k in range(count):
        put1(y, step(r, surface, "boot", (0.45 + 0.55 * k / max(1, count - 1))), k * per * r.uniform(0.97, 1.03))
    return lp(y, 900, 2) * g


# ================================================================ the prison, the interrogation
def prison_bed(n, r):
    """a stone prison: low air, far drips, the odd far metal clank and echoing voice (stereo, dry: the room adds echo)"""
    out = lp(stereo_noise(n, r, 1.4, 0.5), 600, 2) * 0.3
    out += st(drips(n, r, 0.8) * 0.4)
    tm = r.uniform(0.5, 2.0)
    while tm < n / SR - 1:
        c = modal(0.8, [(r.uniform(300, 420), 0.6, 0.25), (r.uniform(700, 900), 0.4, 0.15), (r.uniform(1500, 1900), 0.2, 0.08)], r)
        place(out, pan(lp(c, 1800, 1) * r.uniform(0.15, 0.4), r.uniform(-0.8, 0.8)), tm)
        tm += r.exponential(2.5) + 1.0
    return out


def bolt_slide(r, dur=0.4, g=1.0):
    """an iron bolt drawn back: a rough metal scrape ending in a clank (anchor = the clank)"""
    n = ns(dur + 0.6)
    y = np.zeros(n)
    sc = bp(colored(ns(dur), r, 0.3), 1200, 6000, 1) * (0.4 + 0.6 * smooth_noise(ns(dur), r, 18.0) ** 2) * np.linspace(0.3, 1.0, ns(dur)) * 0.5
    put1(y, sc, 0.0)
    cl = modal(0.6, [(r.uniform(420, 520), 0.8, 0.2), (r.uniform(1100, 1300), 0.5, 0.12), (r.uniform(2300, 2700), 0.3, 0.07), (r.uniform(3900, 4400), 0.15, 0.04)], r)
    cl += lp(r.standard_normal(ns(0.6)), 400, 2) * np.exp(-tt(0.6) / 0.02) * 1.0
    put1(y, cl, dur)
    return fades(y * g, 0.002, 0.08), dur


def cell_door(r, dur=1.6, g=1.0):
    """the heavy cell door swinging open on iron hinges: a long low groan + squeal (anchor = 0)"""
    y = hinge(r, dur, r.uniform(330, 420), 1.0, 0.8)
    y = addm(y, lp(colored(ns(dur), r, 1.3), 300, 2) * np.sin(np.pi * np.linspace(0, 1, ns(dur))) * 0.3)
    return y * g


def chair_creak(r, g=1.0):
    return creak(r, r.uniform(0.25, 0.45), r.uniform(60, 90), r.uniform(90, 130), ((r.uniform(280, 340), 10, 1.0), (r.uniform(600, 700), 9, 0.5)), g, 0.4)


# ================================================================ 1914 press, today's phones, the 2025 night
def magnesium_flash(r, g=1.0):
    """a magnesium flash lamp firing: a sharp 'pop', a bright 'fffoomp' of burning powder with a crackle (anchor = the pop)"""
    n = ns(1.0)
    t = np.arange(n) / SR
    pop = bp(r.standard_normal(n), 400, 7000, 1) * np.exp(-t / 0.004) * 1.4 + lp(r.standard_normal(n), 250, 2) * np.exp(-t / 0.03) * 1.6
    e = np.clip(t / 0.015, 0, 1) * np.exp(-t / 0.22)
    whf = _band_sweep(n, r, 2500 * np.exp(-t / 0.5) + 600, 1.2, 0.6) * e * 0.9
    cr = texture(n, r, 900 * np.exp(-t / 0.12), [ring(r, 0.004, [r.uniform(2500, 8000)], 0.0006, 1.0) for _ in range(5)], sigma=0.7) * np.exp(-t / 0.2) * 0.35
    return fades(pop + whf + cr, 0.0003, 0.1) * g


def box_shutter(r, g=1.0):
    """a 1910s press camera's shutter: a mechanical 'clack' (two blinds) with a spring twang"""
    n = ns(0.18)
    y = np.zeros(n)
    put1(y, modal(0.08, [(r.uniform(1500, 1900), 0.7, 0.01), (r.uniform(3200, 3800), 0.4, 0.006)], r), 0.0)
    put1(y, modal(0.08, [(r.uniform(1100, 1400), 0.6, 0.012), (r.uniform(2600, 3000), 0.3, 0.007)], r), 0.035)
    y += lp(r.standard_normal(n), 600, 2) * np.exp(-tt(0.18) / 0.01) * 0.4
    return fades(y * g, 0.0003, 0.03)


def phone_shutter(r, g=1.0):
    """a phone camera's shutter sound: a crisp synthetic double 'ch-chk'"""
    n = ns(0.16)
    y = np.zeros(n)
    for tm, a, lo, hi in ((0.0, 1.0, 2500, 9000), (0.055, 0.8, 1800, 7000)):
        m = ns(0.03)
        c = bp(r.standard_normal(m), lo, hi, 2) * np.exp(-tt(0.03) / 0.004) + np.sin(TAU * 1200 * tt(0.03)) * np.exp(-tt(0.03) / 0.003) * 0.3
        put1(y, c * a, tm)
    return fades(y * g, 0.0003, 0.02)


def pop_sparkle(r, g=1.0, f=None):
    """one figure popping into today (era morph): a tiny soft 'blip' + air"""
    f = f or r.uniform(1400, 3200)
    y = modal(0.12, [(f, 0.5, 0.03), (f * 2.01, 0.2, 0.02)], r) * (1 - np.exp(-tt(0.12) / 0.002))
    y += bp(r.standard_normal(ns(0.12)), 2000, 8000, 1) * np.exp(-tt(0.12) / 0.01) * 0.15
    return fades(y * g, 0.0005, 0.03)


def era_morph(r, dur, rate0=4.0, rate1=22.0):
    """the room time-lapsing to today: a swirling time air + a rising scatter of figure pops (stereo; anchor = 0)"""
    n = ns(dur)
    t = np.arange(n) / SR
    k = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 0.8
    y = time_air(n, r, k) * 0.7
    tm = 0.15 * dur
    while tm < dur * 0.92:
        u = tm / dur
        place(y, pan(pop_sparkle(r, r.uniform(0.3, 0.8), 1300 + 2200 * u * r.uniform(0.8, 1.2)), r.uniform(-0.9, 0.9)), tm)
        tm += 1 / (rate0 + (rate1 - rate0) * np.sin(np.pi * u))
    return y


def alarm_bell(n, r, f0=1150.0, rate=19.0):
    """a museum electric alarm bell ringing: the striker hammering a steel gong (inharmonic partials), a little rattle;
    mono"""
    t = np.arange(n) / SR
    ph = (t * rate * (1 + 0.01 * smooth_noise(n, r, 2.0))) % 1.0
    exc = np.exp(-ph / 0.004) * (0.85 + 0.15 * r.random(n))
    exc = np.convolve(exc, np.ones(8) / 8, mode="same")
    y = resbank(exc, [(f0, 220, 1.0), (f0 * 2.76, 260, 0.6), (f0 * 5.40, 260, 0.35), (f0 * 1.51, 160, 0.3), (f0 * 8.9, 260, 0.12)])
    y = y / (np.percentile(np.abs(y), 99.5) + 1e-9)
    y += bp(r.standard_normal(n), 3000, 8000, 1) * np.exp(-ph / 0.002) * 0.3
    return y


def siren(n, r, lo=640.0, hi=980.0, period=1.6):
    """a two-tone security siren (hi-lo), slightly soft square-ish tone; mono"""
    t = np.arange(n) / SR
    u = (t / period) % 1.0
    f = ndimage.uniform_filter1d(np.where(u < 0.5, hi, lo).astype(float), ns(0.02))
    ph = phase(f)
    y = sum(np.sin(k * ph) / k ** 1.3 for k in (1, 3, 5, 7)) + 0.2 * np.sin(2 * ph)
    return bp(y, 400, 5000, 1) * 0.5


def night_hum(n, r):
    """a museum at night: ventilation air, the mains hum of the case lights (stereo)"""
    t = np.arange(n) / SR
    air = lp(stereo_noise(n, r, 1.2, 0.5), 900, 2) * 0.35
    hum = 0.25 * np.sin(TAU * 100 * t) + 0.12 * np.sin(TAU * 200 * t + 0.4) + 0.05 * np.sin(TAU * 300 * t + 1.0)
    return air + st(hum * (1 + 0.05 * smooth_noise(n, r, 0.4)))


def vest_swish(r, g=1.0):
    """a hi-vis nylon vest swishing with a stride"""
    return cloth(r, r.uniform(0.18, 0.28), 1.0, 1.6, 0.0) * g


def glass_shatter(r, g=1.0, dur=2.6):
    """a display case pane bursting: the hit (thump + crack), the burst of shards, the shower of pieces falling and
    tinkling on the floor (stereo; anchor = the hit)"""
    n = ns(dur)
    t = np.arange(n) / SR
    out = np.zeros((2, n))
    hit = lp(r.standard_normal(n), 300, 2) * np.exp(-t / 0.04) * 2.0 + np.sin(TAU * 70 * t) * np.exp(-t / 0.06) * 1.2
    crack = bp(r.standard_normal(n), 1500, 12000, 1) * np.exp(-t / 0.012) * 2.0
    out += st(hit + crack)
    burst_e = np.clip(t / 0.003, 0, 1) * np.exp(-t / 0.18)
    for ch in range(2):
        sh = texture(n, r, 2500 * burst_e + 1, [modal(0.06, [(r.uniform(2500, 9000), 0.6, r.uniform(0.006, 0.02)), (r.uniform(5000, 11000), 0.3, 0.008)], r) for _ in range(10)], sigma=0.7)
        out[ch] += sh * 0.6
    fall_e = np.clip((t - 0.15) / 0.1, 0, 1) * np.exp(-np.maximum(t - 0.25, 0) / 0.7)
    for ch in range(2):
        ti = texture(n, r, 260 * fall_e + 0.5, [modal(0.12, [(r.uniform(3000, 8000), 0.5, r.uniform(0.01, 0.04)), (r.uniform(6000, 10000), 0.25, 0.015)], r) for _ in range(10)], sigma=0.8)
        out[ch] += ti * 0.4
    out += st(bp(r.standard_normal(n), 2000, 9000, 1) * np.exp(-t / 0.35) * 0.15)
    return fades(out * g, 0.0003, 0.2)


def strike_swing(r, g=1.0):
    """a fast arm swing (gloved fist) cutting the air (anchor = end)"""
    x, a = whoosh(r, 0.28, 400, 2500, 0.85, 0.8, 0.8, 6.0)
    return x * g, a


# ================================================================ newspapers
def papers_flock(n, r, dens, far=1.0):
    """a flock of newspapers flapping through the air (stereo): flutter grains + air"""
    ker = paper_flap_kernels(r, 8, 700, 6000)
    out = np.zeros((2, n))
    for ch in range(2):
        out[ch] = texture(n, r, 30 + 160 * dens, ker, dens, sigma=0.6) * 0.5
    out += bp(stereo_noise(n, r, 0.9, 0.3), 300, 2500, 1) * 0.15 * dens[None, :]
    return lp(out, 7000 / far, 1)


def paper_swoop(r, dur=0.9, g=1.0):
    """one sheet swooping up close to the lens: flutter + whoosh (anchor = closest, at 0.7 dur)"""
    n = ns(dur)
    fl = paper_flutter_one(r, dur, 9.0)
    w, a = whoosh(r, dur, 300, 2800, 0.7, 0.9, 0.9, 3.0)
    return addm(st(fl) * 0.8, w * 0.7) * g, a


def paper_flip(r, g=1.0):
    """a newspaper flipping edge-on in the wind: a quick flap and snap"""
    n = ns(0.3)
    t = np.arange(n) / SR
    fl = bp(r.standard_normal(n), 500, 5000, 1) * np.exp(-((t - 0.06) / 0.04) ** 2) * 0.6
    sn = bp(r.standard_normal(n), 900, 7000, 2) * np.exp(-np.maximum(t - 0.1, 0) / 0.008) * (t >= 0.1) * 1.0
    return fades(fl + sn + 0.3 * cloth(r, 0.3, 0.6, 1.3), 0.002, 0.04) * g


def paper_slap(r, g=1.0):
    """the sheet hitting the lens: a soft papery slap + flutter settling (anchor = the slap)"""
    n = ns(0.5)
    t = np.arange(n) / SR
    s = bp(r.standard_normal(n), 400, 5000, 1) * np.exp(-t / 0.012) * 1.2 + lp(r.standard_normal(n), 300, 2) * np.exp(-t / 0.02)
    return fades(s + 0.4 * paper_handle(r, 0.5, 0.6, 12), 0.0005, 0.05) * g


# ================================================================ v2: REAL recordings for the key actions (owner 2026-11-30: "the knock on
# his door - some strange sounds, definitely not knocking. Take the sound effects seriously.")
# Kenney CC0 packs in assets/sfx/kenney/ (Impact Sounds, RPG Audio; assets/LICENSES.md). Decoded with ffmpeg, never
# executed. Each r* generator layers the recordings (+ a little synthesis for weight / space); if a file is missing it
# falls back to the synthesized v1 sound, and REAL_USED records which recordings were used (cues.txt lists them).
import os as _os
import glob as _glob
import shutil as _shutil
import subprocess as _sp

KENNEY = _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))), "assets", "sfx", "kenney")
_FFMPEG = _shutil.which("ffmpeg") or _os.path.join("G:" + _os.sep, "Generations", "tools", "bin", "ffmpeg.exe")
_REAL = {}
REAL_USED = set()
REAL_MISSING = set()


def real(name, rate=1.0, onset=True):
    """a Kenney CC0 recording '<name>.ogg' (searched in assets/sfx/kenney/*/) as mono float at SR, peak 1, starting 2 ms
    before its onset; rate < 1 plays it slower and lower (tape-style resample). None if missing."""
    key = (name, round(rate, 4), onset)
    if key in _REAL:
        REAL_USED.add(name)
        return _REAL[key].copy()
    paths = _glob.glob(_os.path.join(KENNEY, "*", name + ".ogg"))
    if not paths:
        REAL_MISSING.add(name)
        return None
    r = _sp.run([_FFMPEG, "-v", "error", "-i", paths[0], "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True)
    x = np.frombuffer(r.stdout, np.float32).astype(float)
    if not len(x):
        REAL_MISSING.add(name)
        return None
    x = x - np.mean(x)
    if onset:
        thr = 0.03 * np.max(np.abs(x))
        i0 = max(0, int(np.argmax(np.abs(x) > thr)) - ns(0.002))
        x = x[i0:]
    if abs(rate - 1.0) > 1e-3:
        up = int(round(100 / rate))
        x = signal.resample_poly(x, up, 100)
    x = fades(x / (np.max(np.abs(x)) + 1e-12), 0.0005, 0.01)
    _REAL[key] = x
    REAL_USED.add(name)
    return x.copy()


def pick(r, stem, n=5, fmt="{}_{:03d}"):
    """one of a numbered family, e.g. pick(r, 'impactWood_light') -> impactWood_light_00k"""
    return fmt.format(stem, int(r.integers(0, n)))


def lay(*parts):
    """mix [(signal or None, gain, delay s)] into one mono buffer (None parts skipped)"""
    xs = [(np.asarray(x, float), g, d) for x, g, d in parts if x is not None]
    if not xs:
        return None
    n = max(ns(d) + len(x) for x, g, d in xs)
    y = np.zeros(n)
    for x, g, d in xs:
        put1(y, x * g, d)
    return y


def peak_at(x, win=0.01):
    """time (s) of the loudest moment of x (10 ms envelope)"""
    e = ndimage.uniform_filter1d(np.asarray(x, float) ** 2, max(1, ns(win)))
    return int(np.argmax(e)) / SR


def rknock(r, g=1.0, k=None):
    """one firm knuckle knock on a wooden door (anchor = 0): Kenney impactWood light (the knuckle) + medium + heavy (the
    door's body), with the panel's hollow ring under it"""
    k = int(r.integers(0, 5)) if k is None else k % 5
    y = lay((real(f"impactWood_light_{k:03d}"), 1.0, 0.0), (real(f"impactWood_medium_{(k + 2) % 5:03d}"), 0.55, 0.0),
            (real(f"impactWood_heavy_{(k + 1) % 5:03d}"), 0.45, 0.0))
    if y is None:
        return knock(r, g)
    t = np.arange(len(y)) / SR
    ring_ = modal(len(y) / SR, [(r.uniform(115, 130), 1.0, 0.08), (r.uniform(250, 275), 0.6, 0.05)], r) * np.clip(t / 0.001, 0, 1) * 0.18
    return fades(hp(y + ring_, 55, 2) * g, 0.0003, 0.04)


def rdoor_rattle(r, g=1.0):
    """the door shaking in its frame after the knocks: the latch rattling + a small creak (anchor = 0)"""
    y = lay((real("metalLatch", r.uniform(0.95, 1.1)), 0.5, 0.0), (real("metalLatch", r.uniform(0.8, 0.9)), 0.3, r.uniform(0.05, 0.08)),
            (real("creak3", 1.1), 0.25, 0.04))
    return knob_rattle(r, 0.3, 0.5) if y is None else y * g


def rstep(r, surface="wood", shoe="leather", w=1.0):
    """one footstep from the recordings (anchor = heel): wood / parquet = footstep_wood body + an RPG heel step; stone /
    cobble = footstep_concrete (+ heel); marble with sneakers = footstep_carpet + a soft concrete tap; snow; gravel"""
    i, j = int(r.integers(0, 5)), int(r.integers(0, 10))
    heel = real(f"footstep{j:02d}", r.uniform(0.95, 1.05))
    if surface in ("wood", "parquet"):
        y = lay((real(f"footstep_wood_{i:03d}", r.uniform(0.95, 1.05)), 0.8, 0.0), (heel, 0.75 if shoe != "soft" else 0.3, 0.0))
    elif surface in ("stone", "cobble"):
        y = lay((real(f"footstep_concrete_{i:03d}", r.uniform(0.92, 1.05)), 1.0, 0.0), (heel, 0.35, 0.0))
        if y is not None and surface == "cobble":
            y = lay((y, 1.0, 0.0), (real(f"footstep_grass_{i:03d}", 1.2), 0.08, 0.0))
    elif surface == "marble":
        y = lay((real(f"footstep_carpet_{i:03d}", r.uniform(0.95, 1.05)), 0.8, 0.0), (real(f"footstep_concrete_{(i + 2) % 5:03d}", 1.1), 0.45, 0.0))
    elif surface == "snow":
        y = real(f"footstep_snow_{i:03d}", r.uniform(0.95, 1.05))
    else:
        y = lay((real(f"footstep_grass_{i:03d}", 0.9), 0.7, 0.0), (heel, 0.4, 0.0))
    if y is None:
        return step(r, {"cobble": "cobble", "stone": "stone", "marble": "marble", "snow": "gravel"}.get(surface, "parquet"),
                    shoe if shoe in ("leather", "boot", "sneaker", "soft", "toy") else "leather", w)
    if shoe == "sneaker":
        y = lp(y, 5000, 1)
    elif shoe == "boot":
        y = peq(y, 160, 3, 1.0)
    return fades(y * w, 0.0003, 0.03)


def rcloth(r, g=1.0, kind="cloth"):
    """a cloth / coat movement from the recordings (cloth1-4; 'belt' = a coat with a belt / buckle)"""
    if kind == "belt":
        y = real(r.choice(["clothBelt", "clothBelt2"]), r.uniform(0.95, 1.05))
    else:
        y = real(f"cloth{int(r.integers(1, 5))}", r.uniform(0.92, 1.08))
    return cloth(r, 0.4, g) if y is None else y * g


def rpaper(r, kind="flip", g=1.0):
    """paper from the recordings: flip (bookFlip1-3), open, close, place (a card / sheet set down)"""
    name = {"flip": f"bookFlip{int(r.integers(1, 4))}", "open": "bookOpen", "close": "bookClose", "place": f"bookPlace{int(r.integers(1, 4))}"}[kind]
    y = real(name, r.uniform(0.95, 1.05))
    return paper_handle(r, 0.4, g, 8) if y is None else y * g


def rdoor_open(r, rate=1.0, g=1.0):
    """a door opening (latch + hinge) from the recordings; rate < 1 = a heavier, bigger door (anchor = the latch)"""
    y = real(f"doorOpen_{int(r.integers(1, 3))}", rate)
    if y is None:
        return door_open(r, 1.0 / rate, 480 * rate, 1 - rate) * g
    return y * g


def rdoor_close(r, rate=1.0, g=1.0):
    """a door shutting (anchor = its loudest moment, the slam)"""
    y = real(f"doorClose_{int(r.integers(1, 5))}", rate)
    if y is None:
        return door_close(r, g)
    return y * g, peak_at(y)


def rknob_rattle(r, dur=0.7, g=1.0):
    """a locked door's handle yanked hard: the latch rattling against the strike plate, the door knocking in its frame"""
    n = ns(dur + 0.3)
    y = np.zeros(n)
    tm, k = 0.0, 0
    if real("metalLatch") is None:
        return knob_rattle(r, dur, g)
    while tm < dur - 0.05:
        a = r.uniform(0.6, 1.0) * (1 - 0.35 * tm / dur)
        put1(y, real("metalLatch", r.uniform(0.85, 1.15)) * a, tm)
        if k % 2 == 0:
            put1(y, real(f"impactWood_light_{int(r.integers(0, 5)):03d}", r.uniform(1.0, 1.2)) * 0.35 * a, tm + 0.004)
        tm += r.uniform(0.08, 0.13)
        k += 1
    return fades(y * g, 0.0005, 0.04)


def rkeys(r, g=1.0):
    """a bunch of keys jingling on a ring (the worker coming down the corridor)"""
    y = real(r.choice(["handleCoins", "handleCoins2"]), r.uniform(1.05, 1.2))
    return jingle_bells(r, 0.4) * g if y is None else hp(y, 900, 1) * g


def rkey_turn(r, g=1.0):
    """a key slid in and turned in an old lock: keys, the click, the bolt drawn (anchor = the bolt)"""
    pre = 0.32
    y = lay((rkeys(r, 0.35), 1.0, 0.0), (real("metalClick", 0.9), 0.8, 0.16), (real("metalLatch", 0.8), 1.0, pre), (real("impactWood_light_002", 1.1), 0.3, pre + 0.005))
    if y is None:
        return key_turn(r, g)
    return y * g, pre


def rframe_lift(r, g=1.0, dur=0.9):
    """the heavy gilt frame lifted off its iron hooks: the frame's wood groaning (creak, slowed), the hook wires scraping
    with small iron clinks"""
    y = lay((real(r.choice(["creak1", "creak2"]), 0.7), 0.8, 0.0), (real("impactMetal_light_001", 1.3), 0.25, 0.12), (real("impactMetal_light_004", 1.2), 0.2, dur * 0.6))
    return frame_lift(r, dur, g) if y is None else y * g


def rhooks_free(r, g=1.0):
    """the frame comes free of the four hooks: iron clinks + a wooden knock of the frame (anchor = the first clink)"""
    y = lay((real(f"impactMetal_light_{int(r.integers(0, 5)):03d}"), 1.0, 0.0), (real(f"impactMetal_light_{int(r.integers(0, 5)):03d}", 1.1), 0.7, r.uniform(0.05, 0.09)),
            (real("impactWood_medium_003", 1.0), 0.5, 0.02), (real(f"impactMetal_light_{int(r.integers(0, 5)):03d}", 0.9), 0.45, r.uniform(0.13, 0.18)))
    return hooks_free(r, g) if y is None else y * g


def rstool(r, g=1.0):
    """stepping up on a wooden step stool: a creak + the legs knocking the parquet (anchor = the knock)"""
    pre = 0.1
    y = lay((real("creak3", 0.9), 0.5, 0.0), (real("impactWood_light_001", 0.9), 0.8, pre), (real("footstep_wood_002"), 0.5, pre))
    return stool_step(r, g) if y is None else (y * g, pre)


def rlid_open(r, g=1.0):
    """the trunk lid opening: a dry hinge creak (slowed) + the lid's weight settling back (anchor = 0)"""
    y = lay((real("creak2", 0.75), 0.9, 0.0), (real("impactWood_light_003", 0.8), 0.35, 0.45))
    return lid_open(r, 0.6, g) if y is None else y * g


def rfalse_bottom(r, g=1.0):
    """the false bottom lifted out: a board scraping (a slowed creak) and knocking free (a plank) (anchor = 0)"""
    y = lay((real("creak3", 0.8), 0.6, 0.0), (real(f"impactPlank_medium_{int(r.integers(0, 5)):03d}"), 0.7, 0.18), (real("bookPlace1", 0.8), 0.3, 0.3))
    return board_lift(r, 0.6, g) if y is None else y * g


def rcell_door(r, g=1.0):
    """the cell door: the bolt drawn (latch, slowed), the iron clank, the heavy door groaning open on its hinges
    (anchor = the clank)"""
    pre = 0.28
    y = lay((real("metalLatch", 0.7), 0.8, 0.0), (real("impactMetal_heavy_001", 0.8), 1.0, pre), (real("impactMetal_heavy_003", 0.7), 0.45, pre + 0.02),
            (real("creak1", 0.5), 0.7, pre + 0.15), (real("doorOpen_2", 0.6), 0.5, pre + 0.1))
    if y is None:
        x, a = bolt_slide(r, 0.35)
        return x * g, a
    return y * g, pre


def rflash(r, g=1.0):
    """a magnesium flash lamp: a sharp pop (a recorded light impact) + the synthesized 'fffoomp' of burning powder
    (anchor = the pop)"""
    pop = real(f"impactGeneric_light_{int(r.integers(0, 5)):03d}", 1.15)
    syn = magnesium_flash(r, 1.0)
    if pop is None:
        return syn * g
    return lay((syn, 0.8, 0.0), (hp(pop, 300, 1), 0.9, 0.0)) * g


def rshutter_box(r, g=1.0):
    """a 1910s press camera's shutter: a recorded metal click (two blinds)"""
    y = lay((real("metalClick", 1.0), 1.0, 0.0), (real("metalLatch", 1.3), 0.3, 0.03))
    return box_shutter(r, g) if y is None else y * g


def rglass_shatter(r, g=1.0):
    """the crown case's pane bursting: recorded glass impacts layered and staggered (the burst), recorded light / medium
    glass pieces raining on the floor over ~1.5 s, under a synthesized hit + shard spray for size (stereo; anchor = hit)"""
    syn = glass_shatter(r, 0.55)
    n = syn.shape[1]
    out = syn.copy()
    if real("impactGlass_heavy_000") is None:
        return glass_shatter(r, g)
    for k in range(5):
        x = real(f"impactGlass_heavy_{k:03d}", r.uniform(0.85, 1.1))
        place(out, pan(x * r.uniform(0.6, 1.0), r.uniform(-0.6, 0.6)), r.uniform(0.0, 0.05) if k else 0.0)
    for k in range(3):
        place(out, pan(real(f"impactGlass_medium_{int(r.integers(0, 5)):03d}", r.uniform(0.9, 1.1)) * 0.6, r.uniform(-0.8, 0.8)), r.uniform(0.04, 0.2))
    tm = 0.25
    while tm < 1.8:
        x = real(f"impactGlass_light_{int(r.integers(0, 5)):03d}", r.uniform(0.9, 1.3))
        place(out, pan(x * r.uniform(0.15, 0.45) * np.exp(-(tm - 0.25) / 0.9), r.uniform(-0.9, 0.9)), tm)
        tm += r.exponential(0.12) + 0.03
    place(out, pan(real("impactPunch_medium_002", 1.0) * 0.5, 0.05), 0.0)
    return out * g


def rbed_creak(r, g=1.0, springs=0.6):
    """an old iron hotel bed: a recorded wood creak + a little synthesized spring squeak"""
    y = real(f"creak{int(r.integers(1, 4))}", r.uniform(0.85, 1.05))
    if y is None:
        return bed_creak(r, 0.5, g, springs)
    sq = creak(r, len(y) / SR, 30, 45, ((r.uniform(1800, 2300), 25, 1.0), (r.uniform(3600, 4200), 20, 0.5)), 1.0, 0.5) * 0.15 * springs
    return (y + sq[:len(y)]) * g


def rmagnifier(r, g=1.0):
    """a brass-rimmed magnifier picked up: a small recorded metal click + the hand's cloth"""
    y = lay((real("metalClick", 1.3), 0.4, 0.0), (rcloth(r, 0.5), 1.0, 0.02))
    return magnifier(r, g) if y is None else y * g


def rcard(r, dur=0.8, g=1.0):
    """a photo card sliding in and set down: a soft swish + a recorded paper placement (anchor = 0, lands at dur)"""
    pl = real(f"bookPlace{int(r.integers(1, 4))}", 1.1)
    sw = card_slide(r, dur)
    if pl is None:
        return sw * g
    return addm(sw * 0.7, np.r_[np.zeros(ns(dur - 0.02)), pl * 0.6]) * g


# ================================================================ v2: the two ElevenLabs recordings (assets/sfx/elevenlabs, assets/LICENSES.md)
#   museum_crowd_walla_loop.mp3  8 s seamless loop (museum crowd murmur in a big hall, French voices, steps) - mono-ish:
#                                every crowd bed reads it at 2-3 different offsets (decorrelated stereo), its own rate / EQ
#   steam_train_viaduct.mp3      4.5 s pass (the whistle dominates 0.4-2.3 s, chuffs / hiss / clacks under and after it)
ELEVEN = _os.path.join(_os.path.dirname(KENNEY), "elevenlabs")
_REC = {}


def rec(name, rate=1.0):
    """an ElevenLabs recording (assets/sfx/elevenlabs/<name>.mp3) as stereo float at SR, peak 1 (None if missing)"""
    key = (name, round(rate, 4))
    if key in _REC:
        REAL_USED.add(name)
        return _REC[key].copy()
    p = _os.path.join(ELEVEN, name + ".mp3")
    if not _os.path.exists(p):
        REAL_MISSING.add(name)
        return None
    r = _sp.run([_FFMPEG, "-v", "error", "-i", p, "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"], capture_output=True)
    x = np.frombuffer(r.stdout, np.float32).astype(float).reshape(-1, 2).T
    if not x.shape[1]:
        REAL_MISSING.add(name)
        return None
    x = x - x.mean(axis=1, keepdims=True)
    if abs(rate - 1.0) > 1e-3:
        x = signal.resample_poly(x, int(round(100 / rate)), 100, axis=1)
    x = x / (np.max(np.abs(x)) + 1e-12)
    _REC[key] = x
    REAL_USED.add(name)
    return x.copy()


def loop_rec(name, n, offset=0.0, rate=1.0, xfade=0.6):
    """n samples of a seamless loop recording from `offset` s (equal-power crossfaded repeats; mono sum)"""
    x = rec(name, rate)
    if x is None:
        return None
    m = x.mean(0)
    L, xf = len(m), ns(xfade)
    out = np.zeros(n + L)
    k0 = int(offset * SR) % L
    seg_ = np.concatenate([m[k0:], m[:k0]])                  # start the loop at the offset
    pos = 0
    up = np.sin(np.linspace(0, np.pi / 2, xf)) ** 2
    while pos < n:
        s = seg_.copy()
        if pos > 0:
            s[:xf] *= up
            out[pos:pos + xf] *= up[::-1]
        out[pos:pos + L] += s
        pos += L - xf
    return out[:n]


WALLA = {   # per scene: (offsets s, rate, low cut, high cut, presence dB @ 2 kHz, pan spread)
    "far": ((1.3, 5.1), 1.0, 220, 3000, -2.0, 0.7),          # 1911: visitors passing the empty spot (the hall, distant)
    "salon1910": ((0.0, 3.7), 0.98, 160, 5500, 0.0, 0.8),     # 1910: visitors in the salon, unhurried
    "1914": ((2.2, 5.9, 4.1), 1.04, 140, 7000, 2.5, 0.9),     # 1914: the excited crowd at the return (a little faster, brighter)
    "today": ((6.3, 1.8, 3.1), 0.96, 120, 8000, 1.5, 1.0),    # today: denser, wider, more air
    "panic": ((4.6, 0.7), 1.08, 180, 7500, 3.5, 0.9),         # the alarm: the crowd's murmur jumps up
}


def walla(n, r, kind="salon1910"):
    """the recorded museum crowd for one scene: the loop read at 2-3 offsets (each its own pan, decorrelated), the scene's
    rate and EQ; falls back to the synthesized babble"""
    offs, rate, lo, hi, pres, spread = WALLA[kind]
    layers = [loop_rec("museum_crowd_walla_loop", n, o, rate * (1 + 0.01 * i)) for i, o in enumerate(offs)]
    if layers[0] is None:
        return babble(n, r, 12, 1.4 if kind != "today" else 1.1, 1.2)
    out = np.zeros((2, n))
    for i, y in enumerate(layers):
        p = spread * (-1 + 2 * i / max(1, len(layers) - 1)) if len(layers) > 1 else 0.0
        out += pan(y, p * 0.8)
    out = bp(out, lo, hi, 1)
    if pres:
        out = peq(out, 2000, pres, 0.8)
    return out / np.sqrt(len(layers))


def train_pass(r, muffled=False):
    """the recorded steam train on the viaduct (whistle, chuffs, hiss, clacks); muffled = heard from inside a
    compartment (low-passed, the walls' resonance). Returns (stereo, anchor = the whistle's onset)."""
    x = rec("steam_train_viaduct")
    if x is None:
        y = steam_whistle(r, 1.3, 540.0)
        return (lp(y, 900, 2) if muffled else y), 0.0
    env = ndimage.uniform_filter1d(x.mean(0) ** 2, ns(0.02))
    a = int(np.argmax(env > 0.1 * env.max())) / SR
    if muffled:
        x = peq(lp(x, 750, 2), 180, 4, 0.9) * 1.4
    return x, a
