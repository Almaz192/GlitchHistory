# Sound generators for Glitch History video 03 "Yamaguchi" (6 / 9 August 1945). Builds on the video-01 / 02 kits
# (sfx_onoda_gen.py, sfx_mona_gen.py, dsp.py: imported read-only as libraries). Owner's rule (DECISIONS.md "Звуки —
# всерьёз"): KEY ACTIONS ARE REAL RECORDINGS - Kenney CC0 (assets/sfx/kenney: impact-sounds, rpg-audio) and ElevenLabs
# Sound Effects v3 (assets/sfx/elevenlabs: the cicada chorus, the tram, the shock-wave gust, the office windows, the
# steam train); synthesis only for beds and small things. Tone (hard): respectful, serious - NO explosion booms, no
# screams; the bombs are a low swelling pressure rumble far away.
#   beds    cicadas (recorded loop, near / through windows / far), bureau room tone + electric desk fan, Hiroshima street
#           (far traffic, sparrows), river lapping on the stone embankment, high-altitude wind, hilltop wind + shirt
#           flutter, after-blast air (low far roar, dust hiss, grit), sea at dawn, steam train on the coast + carriage
#           interior, Nagasaki office (pencils, paper, activity that stops), wall clock, harbour water
#   events  far cloud rumble, flash pressure swell, drawing rolled up, calendar page torn + falling, suitcase lid + latches,
#           bows, pocket pats, hanko picked up / dabbed on the ink pad / pressed on the paper (the key thump) / lifted,
#           tram pass (recorded), shock-wave gust (recorded), suitcase ripped away, body fall, grit patter, dust settling,
#           heavy breathing, sitting up, chairs turning, papers lifting, office windows bursting (recorded), crawling
#           out from under the desk, photo prints sliding in
# Every function returns mono (n,) or stereo (2, n) at dsp.SR (some return (signal, anchor seconds)).
import numpy as np
from scipy import signal
from dsp import SR, TAU, ns, tt, lp, hp, bp, peq, colored, smooth_noise, fades, shape, phase, modal, pan, st, widen, place
import sfx_mona_gen as M
import sfx_onoda_gen as O
from sfx_mona_gen import real, rec, lay, peak_at, rcloth, rpaper, rstep, addm, put1, texture, grain, ring, stereo_noise


def _env(n, att, rel):
    t = np.arange(n) / SR
    return np.clip(t / max(att, 1e-4), 0, 1) * np.clip((n / SR - t) / max(rel, 1e-4), 0, 1)


def rec_loop(name, n, r, offs=(0.0, 3.7), spread=0.7, rate=1.0, xfade=0.8):
    """n samples of a recorded seamless loop read at several offsets (each its own pan, decorrelated stereo); None if
    the recording is missing"""
    layers = [M.loop_rec(name, n, o, rate * (1 + 0.006 * i), xfade) for i, o in enumerate(offs)]
    if layers[0] is None:
        return None
    out = np.zeros((2, n))
    for i, y in enumerate(layers):
        p = spread * (-1 + 2 * i / max(1, len(layers) - 1)) if len(layers) > 1 else 0.0
        out += pan(y, p)
    return out / np.sqrt(len(layers))


# ================================================================ beds
def cicadas(n, r, where="out"):
    """the Japanese summer cicada chorus (recorded loop): 'out' = in the trees around (wide), 'street' = a little further,
    'window' = through the bureau windows (muffled), 'far' = distant; synthesized pulsing buzz if the file is missing"""
    y = rec_loop("cicadas_japan_summer_loop", n, r, (0.0, 4.9, 8.3), 0.8)
    if y is None:
        t = np.arange(n) / SR
        y = np.zeros((2, n))
        for ch in range(2):
            puls = 0.55 + 0.45 * np.sin(TAU * r.uniform(5, 8) * t + r.uniform(0, TAU)) ** 2
            y[ch] = bp(colored(n, r, 0.2), 3800, 7000, 2) * puls * (0.7 + 0.3 * smooth_noise(n, r, 0.3))
    if where == "street":
        y = lp(y, 9000, 1)
    elif where == "window":
        y = peq(lp(y, 3200, 2), 5000, -6, 0.7)
    elif where == "far":
        y = lp(y, 2600, 2)
    return y


def room_tone(n, r, dark=550.0):
    """a quiet wooden room: soft low air + the faintest high hiss"""
    return lp(stereo_noise(n, r, 1.5, 0.5), dark, 2) * 0.5 + hp(stereo_noise(n, r, 0.3, 0.2), 4000, 1) * 0.01


def desk_fan(n, r, osc=7.5):
    """a 1940s electric desk fan oscillating slowly: motor hum (100 / 200 Hz + a little whine), the blades' air with a
    soft blade-pass flutter, sweeping left-right every `osc` s"""
    t = np.arange(n) / SR
    sweep = np.sin(TAU * t / osc + r.uniform(0, TAU))
    hum = (np.sin(TAU * 100 * t) * 0.5 + np.sin(TAU * 200.4 * t) * 0.25 + np.sin(TAU * 1180 * t) * 0.02) * (1 + 0.05 * smooth_noise(n, r, 2.0))
    flutter = 1 + 0.25 * np.sin(TAU * 21.0 * t + 0.4 * np.sin(TAU * 0.7 * t))
    air = bp(colored(n, r, 0.9), 250, 3200, 1) * flutter * (0.75 + 0.25 * (0.5 + 0.5 * sweep))
    tick = np.zeros(n)
    for k in range(int(n / SR / osc) + 2):                 # the oscillating gear clicks at each end of the sweep
        put1(tick, ring(r, 0.03, [r.uniform(2400, 3000)], 0.004, 0.3) * 0.04, (k + 0.25) * osc)
    out = np.stack([air * (1 - 0.3 * sweep), air * (1 + 0.3 * sweep)]) * 0.5
    return out + st(hum * 0.05 + tick)


def street_1945(n, r):
    """a Hiroshima street, summer morning: far traffic rumble, the odd far cart / bicycle bell, sparrows (no voices)"""
    out = lp(stereo_noise(n, r, 1.6, 0.4), 420, 2) * 0.35
    tm = r.uniform(0.5, 2.0)
    while tm < n / SR:
        b = modal(0.6, [(r.uniform(2900, 3300), 1.0, 0.12), (r.uniform(4400, 4900), 0.5, 0.08)], r) * 0.05
        place(out, pan(lp(b, 5000, 1), r.uniform(-0.8, 0.8)), tm)
        tm += r.uniform(5.0, 9.0)
    return out + M.sparrows(n, r, 0.7, 1.5) * 0.35


def river_lap(n, r, k=1.0):
    """river water lapping on a stone embankment: irregular soft sloshes + a low gurgle (stereo)"""
    out = np.zeros((2, n))
    tm = 0.0
    while tm < n / SR:
        d = r.uniform(0.18, 0.45)
        m = ns(d)
        tq = np.arange(m) / SR
        e = np.clip(tq / 0.03, 0, 1) * np.exp(-tq / (d * 0.35))
        f0 = r.uniform(300, 700)
        s = bp(r.standard_normal(m), f0, f0 * r.uniform(2.5, 4.5), 1) * e
        s += np.sin(TAU * r.uniform(140, 260) * tq * (1 - 0.3 * tq / d)) * e * 0.15        # the little hollow 'plop'
        place(out, pan(s * r.uniform(0.4, 1.0), r.uniform(-0.7, 0.7)), tm)
        tm += r.exponential(0.35) + 0.12
    gurgle = bp(stereo_noise(n, r, 0.8, 0.3), 180, 900, 1) * (0.5 + 0.5 * np.abs(smooth_noise(n, r, 9.0)))[None, :] * 0.25
    return (out + gurgle) * k


def high_wind(n, r):
    """high-altitude air over the cloud sea: broad soft wind + a thin whistle"""
    return M.alpine_wind(n, r, 1.0, 0.25) + lp(stereo_noise(n, r, 1.8, 0.2), 300, 2) * 0.25


def hill_wind(n, r):
    """the hilltop: a steady breeze in the grass (rustle grains) + soft gusts"""
    g = np.clip(0.6 + 0.4 * smooth_noise(n, r, 0.2), 0.2, 1.1)
    out = M.alpine_wind(n, r, 0.8, 0.08)
    grass = np.stack([M.leaves(n, r, 80 + 260 * g ** 2, 1800, 9000), M.leaves(n, r, 80 + 260 * g ** 2, 1800, 9000)]) * 0.18
    return out + grass


def shirt_flutter(n, r, w=None):
    """a cotton shirt flapping in the wind on the hill: flap pulses (5-9 Hz) whose depth follows the gusts, small snaps
    (recorded cloth) on the strongest gusts; w = per-sample wind 0..1"""
    t = np.arange(n) / SR
    w = np.ones(n) if w is None else w
    gust = np.clip(0.5 + 0.5 * smooth_noise(n, r, 0.35), 0, 1) * w
    fr = 5.5 + 3.0 * gust
    ph = np.cumsum(fr) / SR
    flap = np.abs(np.sin(np.pi * ph)) ** 6
    y = bp(colored(n, r, 0.6), 350, 4500, 1) * (0.25 + 0.75 * flap) * gust ** 1.5
    peaks = np.flatnonzero((gust[1:-1] > gust[:-2]) & (gust[1:-1] >= gust[2:]) & (gust[1:-1] > 0.75))
    last = -1e9
    for i in peaks:
        if i - last > ns(1.2):
            c = rcloth(r, 0.5)
            put1(y, c, i / SR - 0.1)
            last = i
    return widen(y, r, 7, 0.4)


def after_air(n, r):
    """after the blast: a low far roar rolling (no detail), a dusty hiss, grit still ticking down here and there"""
    roar = lp(stereo_noise(n, r, 2.0, 0.5), 160, 2) * (0.7 + 0.3 * smooth_noise(n, r, 0.15))[None, :]
    hiss = bp(stereo_noise(n, r, 0.5, 0.2), 1500, 7000, 1) * 0.06 * (0.6 + 0.4 * smooth_noise(n, r, 0.5))[None, :]
    grit = np.stack([texture(n, r, 2.0, [grain(r, 0.02, 2000, 8000, 0.003) for _ in range(5)]),
                     texture(n, r, 2.0, [grain(r, 0.02, 2000, 8000, 0.003) for _ in range(5)])]) * 0.25
    return roar + hiss + grit


def sea_dawn(n, r):
    """the calm sea along the coast at dawn (soft far waves)"""
    return O.ocean_far(n, r)


def carriage(n, r):
    """inside a wooden third-class carriage: wheels over the rail joints (muffled), the body's rumble, window and
    luggage-rack rattles, wood creaks"""
    y = lp(M.train_bed(n, r, 0.85, 1.0), 900, 2) * 1.2
    rat = np.stack([texture(n, r, 7.0, [ring(r, 0.04, [r.uniform(900, 2600)], 0.006, 0.6) for _ in range(6)]) for _ in range(2)]) * 0.12
    cr = np.zeros(n)
    tm = r.uniform(0.5, 2.0)
    while tm < n / SR:
        x = real(f"creak{int(r.integers(1, 4))}", r.uniform(1.1, 1.4))
        if x is not None:
            put1(cr, lp(x, 2500, 1) * 0.15, tm)
        tm += r.uniform(2.5, 5.0)
    return y + rat + pan(cr, 0.3)


def office_busy(n, r, act):
    """a busy drawing office (act = per-sample activity 0..1): pencil strokes on paper, a page turned here and there, a
    ruler set down - fades to nothing as the activity stops"""
    out = np.zeros((2, n))
    pen = [grain(r, r.uniform(0.08, 0.25), 2500, 7000, 0.06) for _ in range(6)]
    for ch in range(2):
        out[ch] = texture(n, r, 6.0 * act, pen, act) * 0.12
    tm = r.uniform(0.2, 1.0)
    while tm < n / SR:
        a = float(act[min(n - 1, ns(tm))])
        if a > 0.05:
            x = rpaper(r, "flip", 0.35) if r.random() < 0.7 else real(f"impactWood_light_{int(r.integers(0, 5)):03d}", 1.6)
            if x is not None:
                place(out, pan(lp(x, 6000, 1) * a * r.uniform(0.15, 0.35), r.uniform(-0.8, 0.8)), tm)
        tm += r.uniform(0.5, 1.4)
    return out


def harbour_water(n, r):
    """the harbour from the hills: slow water against the quays, far and wide"""
    return lp(river_lap(n, r, 0.7), 2500, 1) + O.ocean_far(n, r) * 0.4


# ================================================================ the bombs: far, low, no booms
def far_rumble(r, dur=7.0, f_sub=34.0, swells=3):
    """a deep long rumble far away (the cloud rising beyond the city / the hills): a slow sub swell + rolling
    low-passed noise in a few long waves, no transient; stereo (anchor = 0, the first rise)"""
    n = ns(dur)
    t = np.arange(n) / SR
    att = np.clip(t / 0.9, 0, 1) ** 1.5
    dec = np.exp(-np.maximum(t - 1.2, 0) / (dur * 0.35))
    roll = np.ones(n) * 0.6
    for k in range(swells):
        c = r.uniform(0.8, dur * 0.6)
        roll += 0.5 * np.exp(-0.5 * ((t - c) / r.uniform(0.5, 1.1)) ** 2)
    body = lp(stereo_noise(n, r, 2.0, 0.6), 140, 2) * roll[None, :]
    sub = np.sin(phase(f_sub * (1 - 0.15 * t / dur))) * 0.6
    return fades((body + st(sub)) * (att * dec)[None, :], 0.05, 0.6)


def pressure_swell(r, dur=3.2):
    """the flash: a low swelling rumble + an airy pressure rise (a band of air climbing), then easing off - not a boom
    (anchor = 0, the flash)"""
    n = ns(dur)
    t = np.arange(n) / SR
    u = np.clip(t / (dur * 0.55), 0, 1)
    rise = np.sin(np.pi / 2 * u) ** 2 * np.exp(-np.maximum(t - dur * 0.55, 0) / (dur * 0.22))
    sub = np.sin(phase(28 + 22 * u)) * rise
    low = lp(stereo_noise(n, r, 2.0, 0.6), 220, 2) * rise[None, :] * 1.2
    fc = 250 * 2 ** (3.3 * u)
    air = M._band_sweep(n, r, fc, 0.8, 0.9, 1024) * rise ** 1.3 * 0.5
    return fades(st(sub * 0.7) + low + widen(air, r, 9, 0.8), 0.02, 0.4)


# ================================================================ the bureau
def paper_roll(r, dur=1.2):
    """a big drawing rolled up on the board: dry paper crackle + the sheet's slide (recorded page flips under it)"""
    n = ns(dur)
    t = np.arange(n) / SR
    e = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 0.8
    cr = texture(n, r, 120 * e + 5, [grain(r, 0.012, 1500, 7000, 0.003) for _ in range(6)], e) * 0.3
    sl = bp(colored(n, r, 0.7), 600, 5000, 1) * e * 0.25
    y = lay((cr + sl, 1.0, 0.0), (rpaper(r, "flip", 0.6), 0.6, 0.05), (rpaper(r, "flip", 0.5), 0.5, dur * 0.55))
    return fades(y, 0.01, 0.08)


def paper_tear(r, fall=0.9):
    """a calendar page torn off its block: an accelerating rip of fibres, then the page fluttering down and landing on
    the floorboards (anchor = 0, the page comes free at ~0.28 s)"""
    d = 0.32
    n = ns(d + fall + 0.6)
    y = np.zeros(n)
    m = ns(d)
    tq = np.arange(m) / SR
    rate = 60 + 900 * (tq / d) ** 1.6
    rip = texture(m, r, rate, [grain(r, 0.006, 1800, 9000, 0.0015) for _ in range(6)], 0.4 + 0.6 * tq / d) * 0.5
    rip += bp(colored(m, r, 0.4), 2500, 9000, 1) * (tq / d) ** 2 * 0.15
    put1(y, fades(rip, 0.005, 0.01), 0.0)
    fl = M.paper_flutter_one(r, fall, 9.0) * 0.25
    put1(y, fl, d)
    land = real(f"bookPlace{int(r.integers(1, 4))}", 1.25)
    if land is not None:
        put1(y, lp(land, 5000, 1) * 0.35, d + fall)
    return y, 0.0


def latch(r, g=1.0):
    """one suitcase latch snapping shut (recorded metal click + a tiny spring)"""
    y = lay((real("metalClick", r.uniform(1.15, 1.35)), 1.0, 0.0), (real("metalLatch", r.uniform(1.4, 1.7)), 0.25, 0.004))
    return M.latch(r, g) if y is None else hp(y, 400, 1) * g


def case_shut(r):
    """a fibre suitcase lid closed (leather + wood thump) and its two latches clicked shut (anchor = the lid)"""
    y = lay((real("dropLeather", 1.1), 0.7, 0.0), (real(f"impactWood_light_{int(r.integers(0, 5)):03d}", 1.2), 0.45, 0.0),
            (latch(r), 0.7, r.uniform(0.34, 0.42)), (latch(r), 0.75, r.uniform(0.6, 0.7)))
    return y


def case_lift(r):
    """the suitcase picked up by its handle (leather handle creak + cloth)"""
    return lay((real(r.choice(["handleSmallLeather", "handleSmallLeather2"]), r.uniform(0.95, 1.1)), 0.8, 0.0), (rcloth(r, 0.4), 1.0, 0.03))


def bow(r):
    """a polite bow: shirt cloth folding down and up"""
    return lay((rcloth(r, 0.7), 1.0, 0.0), (rcloth(r, 0.5), 1.0, 0.45))


def pocket_pats(r, k=3, gap=0.22):
    """patting his trouser pockets: soft palm pats on cotton (+ the faint jingle of nothing there)"""
    n = ns(k * gap + 0.4)
    y = np.zeros(n)
    for i in range(k):
        put1(y, M.hand_pat(r, 0.9), i * gap + r.uniform(-0.02, 0.02))
        c = real(f"cloth{int(r.integers(1, 5))}", r.uniform(1.3, 1.6))
        if c is not None:
            put1(y, c[: ns(0.15)] * 0.35, i * gap)
    return fades(y, 0.002, 0.05)


# ================================================================ the hanko (the key sound of the video: shot 4 and its rhyme in shot 12)
def hanko_pick(r):
    """the little wooden seal picked up off the desk (a light tap, the fingers)"""
    y = lay((real("impactWood_light_002", 1.9), 0.35, 0.0), (rcloth(r, 0.25), 1.0, 0.0))
    return lp(y, 7000, 1)


def hanko_pad(r):
    """the seal dabbed on the red ink pad: a soft damp press (anchor = 0)"""
    y = lay((real("impactSoft_medium_001", 1.35), 0.8, 0.0), (real("impactWood_light_004", 1.6), 0.2, 0.0))
    if y is None:
        return lp(r.standard_normal(ns(0.1)) * np.exp(-tt(0.1) / 0.015), 700, 2)
    t = np.arange(len(y)) / SR
    squish = bp(r.standard_normal(len(y)), 900, 3500, 1) * np.exp(-t / 0.03) * 0.08
    return lp(y + squish, 3500, 2)


def hanko_press(r):
    """THE stamp: the seal pressed onto the paper on the wooden desk - a short dull thump (recorded soft + wood impacts,
    the desk's low body, a tick of paper), the same sound in shot 4 and in its rhyme (shot 12) (anchor = 0)"""
    y = lay((real("impactSoft_heavy_002", 1.05), 0.9, 0.0), (real("impactWood_medium_001", 0.9), 0.55, 0.0),
            (real("impactWood_light_000", 1.2), 0.25, 0.001), (real("bookPlace2", 1.3), 0.18, 0.0))
    if y is None:
        return M.knock(r, 1.0)
    t = np.arange(len(y)) / SR
    body = np.sin(TAU * 118 * t) * np.exp(-t / 0.05) * 0.35 + np.sin(TAU * 74 * t) * np.exp(-t / 0.08) * 0.25
    y = y + body * np.clip(t / 0.001, 0, 1)
    return fades(lp(peq(y, 160, 4, 0.9), 4200, 2), 0.0003, 0.08)


def hanko_lift(r):
    """the seal lifted off the paper: a tiny tacky peel"""
    n = ns(0.08)
    t = np.arange(n) / SR
    return bp(r.standard_normal(n), 2500, 8000, 1) * np.exp(-t / 0.012) * 0.3 + lp(r.standard_normal(n), 900, 1) * np.exp(-t / 0.006) * 0.1


# ================================================================ the street, the river
def tram_pass(r):
    """the recorded 1940s streetcar passing with its two bell dings (ElevenLabs); synthesized fallback: a rolling
    rumble + two bell strikes. Returns (stereo, anchor = the first ding)"""
    x = rec("tram_pass_bell_1940s")
    if x is None:
        n = ns(6.0)
        y = lp(stereo_noise(n, r, 1.8, 0.5), 300, 2) * np.sin(np.pi * np.linspace(0, 1, n)) ** 2
        for k in range(2):
            place(y, pan(modal(1.2, [(1480, 1.0, 0.5), (3700, 0.5, 0.3), (5300, 0.3, 0.2)], r) * 0.4, 0.1), 0.7 + 0.3 * k)
        return y, 0.7
    hi = hp(x.mean(0), 3000, 2)
    env = np.convolve(hi ** 2, np.ones(ns(0.01)) / ns(0.01), mode="same")
    a = int(np.argmax(env > 0.2 * env.max())) / SR
    return x, a


def shock_gust(r):
    """the shock wave as weather, not as a bang: the recorded gust with dust, grit, leaves and papers rushing past and
    dying down (ElevenLabs) + a synthesized low wind push for weight. Returns (stereo, anchor = the gust's peak)"""
    x = rec("shockwave_gust_dust")
    if x is None:
        n = ns(6.0)
        t = np.arange(n) / SR
        e = np.clip(t / 1.4, 0, 1) ** 2 * np.exp(-np.maximum(t - 1.5, 0) / 1.6)
        y = (M.alpine_wind(n, r, 1.3, 0.1) + np.stack([M.leaves(n, r, 600 * e + 10, 1200, 8000, 0.5)] * 2) * 0.4) * e[None, :]
        return y, 1.5
    env = np.convolve(x.mean(0) ** 2, np.ones(ns(0.05)) / ns(0.05), mode="same")
    a = int(np.argmax(env)) / SR
    n = x.shape[1]
    t = np.arange(n) / SR
    push = lp(stereo_noise(n, r, 2.0, 0.5), 180, 2) * (np.clip(t / a, 0, 1) ** 2 * np.exp(-np.maximum(t - a, 0) / 1.2))[None, :] * 0.25
    return x + push, a


def case_ripped(r):
    """his suitcase ripped out of his hand and tumbling away on the stones (wood / leather knocks, two bounces)"""
    y = lay((real("dropLeather", 0.9), 0.7, 0.0), (real("impactWood_medium_002", 1.0), 0.6, 0.18), (real("impactPlank_medium_001", 1.1), 0.45, 0.42),
            (real("impactWood_light_003", 1.2), 0.3, 0.6))
    return lp(y, 6000, 1)


def body_fall(r):
    """thrown on his back on the stone embankment: a heavy soft body impact, the shoulders' slap, a scuff, the shirt
    (anchor = the impact)"""
    pre = 0.12
    y = lay((rcloth(r, 0.8), 1.0, 0.0), (real("impactSoft_heavy_000", 0.85), 1.0, pre), (real("impactPunch_heavy_001", 0.8), 0.35, pre),
            (real("footstep_concrete_003", 0.75), 0.5, pre + 0.05), (real("impactSoft_medium_003", 0.9), 0.4, pre + 0.16), (rcloth(r, 0.6), 1.0, pre + 0.1))
    if y is None:
        return M.lid_slam(r, 1.0), pre
    return lp(y, 5000, 2), pre


def grit_patter(r, dur=2.5):
    """grit, small stones and bits falling back down around him (recorded light impacts, tiny, thinning out)"""
    n = ns(dur + 0.3)
    out = np.zeros((2, n))
    tm = 0.0
    while tm < dur:
        x = real(f"impactGeneric_light_{int(r.integers(0, 5)):03d}", r.uniform(1.6, 2.4))
        if x is not None:
            place(out, pan(hp(x, 900, 1) * r.uniform(0.05, 0.25) * np.exp(-tm / (dur * 0.5)), r.uniform(-0.8, 0.8)), tm)
        tm += r.exponential(0.09) + 0.02
    return out


def dust_settle(r, dur=3.0):
    """dust settling: a fine hiss with sand grains, slowly thinning"""
    n = ns(dur)
    t = np.arange(n) / SR
    e = np.clip(t / 0.3, 0, 1) * np.exp(-t / (dur * 0.45))
    hiss = bp(stereo_noise(n, r, 0.4, 0.2), 2000, 9000, 1) * 0.12
    gr = np.stack([texture(n, r, 90 * e + 2, [grain(r, 0.008, 3000, 10000, 0.0015) for _ in range(5)]) for _ in range(2)]) * 0.25
    return (hiss + gr) * e[None, :]


def heavy_breaths(r, k=4, period=0.95):
    """heavy breathing after the fall: shaky inhales and exhales (anchor = 0)"""
    n = ns(k * period + 1.0)
    y = np.zeros(n)
    for i in range(k):
        g = 1.0 - 0.12 * i
        put1(y, M.breath(r, "inhale", 0.9 * g), i * period)
        put1(y, M.breath(r, "exhale", 1.0 * g), i * period + 0.42)
    return y


def sit_up(r):
    """he sits up on the stones: shirt, a hand pushing on grit, a scrape"""
    return lay((rcloth(r, 0.8), 1.0, 0.0), (real("footstep_concrete_001", 0.7), 0.35, 0.15), (rcloth(r, 0.6), 1.0, 0.4),
               (real("footstep_grass_002", 1.3), 0.2, 0.3))


# ================================================================ Nagasaki: the office, the boss, the second flash
def chair_turn(r, g=1.0):
    """a wooden office chair turning / shifting (a short recorded creak, a leg knocking the boards)"""
    y = lay((real(f"creak{int(r.integers(1, 4))}", r.uniform(1.25, 1.5)), 0.6, 0.0), (real(f"impactWood_light_{int(r.integers(0, 5)):03d}", 1.4), 0.2, r.uniform(0.05, 0.15)))
    return None if y is None else lp(y, 5000, 1) * g


def papers_lift(r, dur=1.4):
    """the papers on the desk lifting and lifting off in the pressure (flutter texture + recorded page flaps)"""
    n = ns(dur)
    t = np.arange(n) / SR
    dens = np.clip(t / (dur * 0.4), 0, 1) * np.exp(-np.maximum(t - dur * 0.5, 0) / (dur * 0.3))
    y = M.papers_flock(n, r, dens) * 0.7
    for k in range(4):
        place(y, pan(rpaper(r, "flip", 0.5), r.uniform(-0.6, 0.6)), k * dur / 5 + r.uniform(0, 0.08))
    return y


def office_burst(r):
    """the office after the second flash: the recorded wooden window frames rattling, the glass bursting and falling on
    the floorboards, the papers flying and settling, all heard inside and muffled (ElevenLabs), + recorded glass
    pieces still falling. Returns (stereo, anchor = the burst)"""
    x = rec("office_windows_burst_muffled")
    if x is None:
        return M.rglass_shatter(r, 0.6), 0.0
    env = np.convolve(x.mean(0) ** 2, np.ones(ns(0.03)) / ns(0.03), mode="same")
    a = int(np.argmax(env)) / SR
    tm = a + 0.6
    while tm < a + 2.2:
        g = real(f"impactGlass_light_{int(r.integers(0, 5)):03d}", r.uniform(0.9, 1.2))
        if g is not None:
            place(x, pan(lp(g, 3500, 2) * r.uniform(0.04, 0.12), r.uniform(-0.7, 0.2)), tm)
        tm += r.exponential(0.25) + 0.08
    return x, a


def frames_rattle(r, dur=0.8):
    """the empty window frames still rattling in their casements (recorded latch / wood, quick and thinning)"""
    n = ns(dur + 0.2)
    y = np.zeros(n)
    tm = 0.0
    while tm < dur:
        a = (1 - tm / dur) ** 1.5
        x = real(f"impactWood_light_{int(r.integers(0, 5)):03d}", r.uniform(1.3, 1.6))
        if x is not None:
            put1(y, x * a * 0.5, tm)
        if r.random() < 0.4:
            put1(y, real("metalLatch", r.uniform(1.2, 1.5)) * a * 0.2, tm + 0.01)
        tm += r.uniform(0.05, 0.1)
    return lp(y, 4000, 2)


def crawl_out(r, dur=1.6):
    """he crawls out from under the desk: shirt / trousers on the boards, a knee and a hand on the floorboards, the
    desk knocked, a board creaking as he gets up (anchor = 0)"""
    y = lay((rcloth(r, 0.8), 1.0, 0.0), (real("footstep_wood_001", 0.85), 0.45, 0.25), (rcloth(r, 0.7), 1.0, 0.55),
            (real("impactWood_light_001", 1.0), 0.3, 0.7), (real("creak2", 1.2), 0.25, 0.9), (real("footstep_wood_003", 0.9), 0.4, 1.1),
            (rcloth(r, 0.7), 1.0, dur - 0.2))
    return lp(y, 6000, 1)


def photo_slide(r, dur=0.85):
    """a photo print sliding in from the side and settling (swish + a recorded paper set down; anchor = 0, lands at dur)"""
    return M.rcard(r, dur, 1.0)
