# Video 01 "Onoda" SFX: every sound effect + ambience bed as a cue list timed to the edit. Edit v2 (2026-11-29): the
# REAL ambience loops of assets/ambience (ElevenLabs SFX: night jungle, day jungle, rain, night beach) are the main beds;
# the father (holding a kerosene lantern) + brother call (wordless), a day/night/rain time-lapse, a breath on the flash, year flips
# only (no DAYS counter). Every cue is timed by beats_onoda.py (= the frames
# of the TS edit itself: word anchors, shot beats, the fire / rain / time-of-day / wind curves, the camera path, the
# walkers' heel strikes), rendered into two stereo buses (main + hits; hits are ducked less under the voice).
# Engine adapted from <ROOT>/Generations/tools/audio/sfx02.py. Levels: an EVENT's level is its max momentary loudness in
# LU vs the voice's integrated loudness; a BED's level is its integrated loudness vs the voice (before its automation
# curve). Every event is auto-trimmed so the voice stays on top on every word it overlaps.
# Positional cues (fire, companions, traveler, lamp) take distance + pan from the real camera path at their frame.
#   python tools/audio/sfx_onoda.py   -> videos/01-onoda/audio/sfx.wav (dry, before ducking) + cue printout
import hashlib
import math
import os
import sys
import zlib
import numpy as np
from dsp import SR, ns, rng, dbg, lp, hp, bp, pan, st, place, fades, make_ir, convolve_st, momentary, momentary_max, integrated
import sfx_onoda_gen as G
import beats_onoda

BT = beats_onoda.Beats()
B = BT.B
FPS = beats_onoda.FPS
DUR = BT.DUR
N = ns(DUR)
HERE = os.path.dirname(os.path.abspath(__file__))
AUD = beats_onoda.AUD
TOTAL = BT.TOTAL
FIRE = np.array([0.0, 0.45, 0.0])


def fr(f):
    return f / FPS


class Cue:
    def __init__(self, frame, name, desc, gen, lvl, p=0.0, room=None, send=0.0, bus="main", cut=None, lpf=None, dt=0.0, kind="event"):
        self.frame, self.t = frame, frame / FPS + dt
        self.name, self.desc, self.gen, self.lvl = name, desc, gen, lvl
        self.p, self.room, self.send, self.bus, self.cut, self.lpf, self.kind = p, room, send, bus, cut, lpf, kind
        self.trim, self.measured = 0.0, None


class Bed:
    """(name, frames [a, b), gen(n, r, t0) -> stereo, level LU vs voice (integrated, before `auto`), fade-in / -out frames,
    auto = per-frame linear gain over the whole video (or None), room send)"""

    def __init__(self, name, a, b, gen, lvl, fin=8, fout=8, auto=None, room=None, send=0.0, desc=""):
        self.name, self.a, self.b, self.gen, self.lvl, self.fin, self.fout, self.auto = name, a, b, gen, lvl, fin, fout, auto
        self.room, self.send, self.desc = room, send, desc


def g0(fn):
    return lambda: (fn(), 0.0)


def pos_of(f, p):
    """(distance m, pan, in front 0..1) of a world point from the camera at frame f"""
    return BT.rel(f, p)


def dist_db(d, ref=2.0, lo=-24.0, hi=6.0):
    return float(np.clip(20 * math.log10(ref / max(d, 0.05)), lo, hi))


def seg(x, t0, n):
    """n samples of a full-length per-sample curve starting at t0 s (edge values outside the video)"""
    i = ns(t0)
    idx = np.clip(np.arange(i, i + n), 0, len(x) - 1)
    return np.asarray(x)[idx]


def curve(vals):
    """per-frame values -> per-sample over the whole video"""
    return np.interp(np.arange(N) / SR, np.arange(len(vals)) / FPS, np.asarray(vals, float))


def height_cross(ground, h, f0, f1, rising):
    """first frame in [f0, f1) where the camera height above `ground` crosses h"""
    H = BT.cam_height(ground)
    for f in range(f0, f1):
        if (rising and H[f] >= h) or (not rising and H[f] <= h):
            return f
    return f1


# ================================================================ automation curves (per frame)
def fire_auto():
    """the campfire's gain over shots 3-4: camera distance to the flames (close at the hand-off, receding in the orbit,
    the dolly between the faces), duller when the camera turns away, a dip while we look out at the empty path"""
    g = np.zeros(TOTAL)
    for f in range(B["seg_years"], B["seg_lastOrder"]):
        d, p, front = pos_of(f, FIRE)
        db = dist_db(d, 3.2, -14, 8) - 4.0 * (1 - front)
        g[f] = db
    a, b = B["s34_around"] + 6, B["s34_believed"] - 4
    t = np.arange(TOTAL)
    dip = np.clip((t - a) / 20, 0, 1) * np.clip((b - t) / 20, 0, 1)
    g -= 5.0 * dip
    end = B["seg_lastOrder"]
    g -= 10.0 * np.clip((t - (end - 18)) / 18, 0, 1)
    return dbg(g)


def fire_close():
    c = np.zeros(TOTAL)
    for f in range(B["seg_years"], B["seg_lastOrder"]):
        d = pos_of(f, FIRE)[0]
        c[f] = float(np.clip((1.6 - d) / 1.3, 0, 1))
    return c


def fire_pan():
    p = np.zeros(TOTAL)
    for f in range(B["seg_years"], B["seg_lastOrder"]):
        p[f] = pos_of(f, FIRE)[1] * 0.7
    return p


def tod_weights():
    """equal-power weights from the edit's time-of-day curve (0 night .. 1 dusk .. 2 day; the time-lapse switches in
    5-7 frames, the beds follow): real night loop (crickets come up at dusk too), real day loop, synth dusk"""
    tod = BT.fr["tod"]
    wn = np.clip(1 - tod, 0, 1)
    wd = np.clip(tod - 1, 0, 1)
    wk = np.clip(1 - np.abs(tod - 1), 0, 1)
    return np.sqrt(np.clip(wn + 0.4 * wk, 0, 1)), np.sqrt(np.clip(wd + 0.25 * wk, 0, 1)), np.sqrt(wk)


def lapse_switches():
    """frames where the time-lapse flips day <-> night (start of each fast tod move inside [tl0, flip]) + direction"""
    tod = BT.fr["tod"]
    out = []
    moving = False
    for f in range(B["s34_tl0"] - 2, B["s34_flip"]):
        d = tod[f + 1] - tod[f]
        if abs(d) > 0.04 and not moving and (not out or f - out[-1][0] >= 9):
            out.append((f, d > 0))
        moving = abs(d) > 0.04
    return out


def counter_rate():
    """0..1 from the days counter speed (days per frame), for the time-lapse air"""
    d = BT.fr["daysS"]
    rate = np.abs(np.gradient(d))
    k = np.clip(np.log10(1 + rate) / np.log10(45), 0, 1)
    k[: B["ov_over"]] = 0
    k[B["ov_found"] + 20:] = 0
    return np.convolve(k, np.ones(9) / 9, mode="same")


def lamp5_auto():
    g = np.zeros(TOTAL)
    lamp = np.array(BT.d["lamp5"], float)
    for f in range(B["seg_lastOrder"], TOTAL):
        g[f] = dist_db(pos_of(f, lamp)[0], 2.2, -40, 4)
    return dbg(g)


# ================================================================ beds
def beds():
    """REAL ambience loops (assets/ambience, ElevenLabs Sound Effects) are the main beds - night beach (shot 2), night /
    day jungle by the time-of-day curve + rain by the rain curve (shot 3 incl. the time-lapse), night jungle (shots 4-5
    and, far below, the final night sky); the synthesized beds sit over them (air, fire, lamps, wind, dusk birds, search
    parties, lantern hiss + creaks, time air, drips)"""
    S1_CAN0 = height_cross(BT.d["ground1"], 34, 0, B["s12_cut"], False)
    S1_CAN1 = height_cross(BT.d["ground1"], 8, 0, B["s12_cut"], False)
    R_CAN0 = height_cross(BT.d["ground5"], 8, B["rise0"], TOTAL, True)
    R_CAN1 = height_cross(BT.d["ground5"], 33, B["rise0"], TOTAL, True)
    night, day, dusk = tod_weights()
    speed = curve(BT.cam_speed())
    rain = curve(BT.fr["rain"])
    fire = curve(BT.fr["fire"])
    wind = curve(BT.fr["wind"])
    close = curve(fire_close())
    fpan = curve(fire_pan())
    tk = curve(counter_rate())
    t = np.arange(TOTAL)
    lamp2 = np.ones(TOTAL)
    for f in range(B["s12_cut"], B["seg_years"]):
        lamp2[f] = dbg(-6 + 13 * min(1.0, max(0.0, (f - (B["s12_lantern"] - 10)) / (B["seg_years"] - B["s12_lantern"] + 6))) ** 1.6)
    last_rain = max(f for f in range(TOTAL) if BT.fr["rain"][f] > 0.05)
    drip_after = np.clip((t - last_rain + 4) / 8, 0, 1) * np.exp(-np.maximum(t - last_rain - 4, 0) / 90.0)
    search = np.clip(np.convolve(BT.fr["search"], np.ones(5) / 5, mode="same"), 0, 1)
    fam = BT.d["FAM"]
    lan_auto = np.zeros(TOTAL)
    for f in range(B["fam_in"], B["fam_out"]):
        d, p, front = pos_of(f, np.array(fam["father"]) + [0, 0.8, 0])
        lan_auto[f] = dbg(dist_db(d, 6.0, -10, 3))
    lan_pan = curve([pos_of(f, np.array(fam["father"]) + [0, 0.8, 0])[1] * 0.7 if B["fam_in"] <= f < B["fam_out"] else 0.0 for f in range(TOTAL)])
    L = [
        # ---- shot 1: the glide, the canopy, the jungle floor
        Bed("high_air", 0, S1_CAN1, lambda n, r, t0: G.high_air(n, r, seg(speed, t0, n)),
            -21, 0, 10, desc="wind over the high glide, level + brightness follow the camera speed (1100 m/s at frame 0 -> landing)"),
        Bed("ocean_far", 0, S1_CAN1 - 4, lambda n, r, t0: G.ocean_far(n, r), -29, 0, 14, desc="the morning sea far below: broad soft wash"),
        Bed("day_jungle_1", S1_CAN0 + 4, B["s12_cut"] - 2, lambda n, r, t0: G.lp(G.amb_loop("day_jungle", n, r, widen_ms=9), 7000, 1), -27, 16, 8,
            room="jungle", send=0.1, desc="REAL day_jungle.mp3 loop (birds, cicadas), softened: the hush of the jungle floor"),
        Bed("jungle_morning", S1_CAN0 + 6, B["s12_cut"], lambda n, r, t0: G.jungle_morning(n, r), -30, 18, 10, room="jungle", send=0.15,
            desc="synth insect hum / drips under it (fades into the dark of the eye)"),
        # ---- shot 2: the night beach 1944
        Bed("night_beach", B["s12_cut"] + 4, B["seg_years"], lambda n, r, t0: G.amb_loop("night_beach", n, r, widen_ms=11), -25, 50, 14,
            desc="REAL night_beach.mp3 loop (surf + crickets), opens as we pull out of the eye"),
        Bed("beach_wind", B["s12_cut"] + 4, B["seg_years"], lambda n, r, t0: G.wind_trees(n, r, np.full(n, 0.35)), -37, 60, 14,
            desc="a soft sea wind in the palms (synth)"),
        Bed("lantern_hiss", B["s12_cut"] + 30, B["seg_years"], lambda n, r, t0: G.lamp_hiss(n, r), -36, 40, 4, auto=lamp2,
            desc="the kerosene lantern's pressure hiss, growing as the camera drifts to it and pushes into the flame"),
        # ---- shots 3-4: the campfire glade
        Bed("campfire", B["seg_years"], B["seg_lastOrder"], lambda n, r, t0: G.pan_t(G.fire_bed(n, r, seg(fire, t0, n), seg(close, t0, n)), seg(fpan, t0, n)),
            -27, 3, 10, auto=fire_auto(), room="jungle", send=0.08,
            desc="campfire bed all the way (roar, crackles, pops, sap hiss) driven by the edit's fire curve; gain + pan from the camera's distance to the flames"),
        Bed("night_jungle_3", B["seg_years"], B["seg_lastOrder"], lambda n, r, t0: G.amb_loop("night_jungle", n, r), -26, 20, 12,
            auto=night, room="jungle", send=0.1, desc="REAL night_jungle.mp3 loop (crickets, frogs), weighted by the time-of-day curve (follows every time-lapse switch)"),
        Bed("day_jungle_3", B["s34_tl0"] - 10, B["seg_traveler"], lambda n, r, t0: G.amb_loop("day_jungle", n, r, widen_ms=9), -26, 6, 10, auto=day,
            room="jungle", send=0.1, desc="REAL day_jungle.mp3 loop (birds, cicadas) for the time-lapse days and the newspaper day"),
        Bed("dusk_3", B["s34_tl0"] - 10, B["seg_traveler"] + 20, lambda n, r, t0: G.jungle_dusk(n, r, [(fr(1190) - t0, 0.25), (fr(1238) - t0, -0.15), (fr(1276) - t0, 0.35)]),
            -31, 10, 20, auto=dusk, room="jungle", send=0.2, desc="synth dusk: still air, a lone bird over the empty path"),
        Bed("wind_3", B["seg_years"], B["seg_lastOrder"], lambda n, r, t0: G.wind_trees(n, r, seg(wind, t0, n)), -32, 20, 12,
            desc="wind in the trees following the edit's wind curve (up with the rain)"),
        Bed("rain_real", B["s34_tl0"], B["s34_flip"] + 10, lambda n, r, t0: G.amb_loop("rain_leaves", n, r, 0.8, widen_ms=13), -22, 2, 2,
            auto=np.sqrt(np.clip(BT.fr["rain"], 0, 1)), room="jungle", send=0.08,
            desc="REAL rain_leaves.mp3 (its steady light-rain section, looped) following the rain curve of the time-lapse"),
        Bed("rain_synth", B["s34_tl0"], B["s34_flip"] + 10, lambda n, r, t0: G.rain_leaves(n, r, seg(rain, t0, n)), -27, 2, 2, room="jungle", send=0.08,
            desc="synth drops on broad leaves under it (density)"),
        Bed("rain_sizzle", B["s34_tl0"], B["s34_flip"] + 10, lambda n, r, t0: st(G.rain_sizzle(n, r, seg((rain * fire), t0, n))), -31, 2, 2,
            desc="rain hissing on the embers"),
        Bed("drips_after", last_rain - 6, B["seg_traveler"], lambda n, r, t0: G.drips(n, r, 9.0, seg(curve(drip_after), t0, n)), -32, 4, 20,
            desc="the canopy keeps dripping after the last rain"),
        Bed("time_air", B["ov_over"], B["ov_found"] + 30, lambda n, r, t0: G.time_air(n, r, seg(tk, t0, n)), -33, 10, 20,
            desc="time-lapse air: a soft swirling wind that rises as the years race"),
        Bed("fam_lantern", B["fam_in"], B["fam_out"], lambda n, r, t0: G.pan_t(G.lamp_hiss(n, r, 1.4).mean(0), seg(lan_pan, t0, n)), -35, 6, 8, auto=lan_auto,
            desc="the kerosene lantern the father holds up (the only light on them): soft pressure hiss near them (gain / pan from the camera)"),
        Bed("search_party", B["s34_tl0"], B["s34_flip"], lambda n, r, t0: G.search_party(n, r, 1.2), -31, 4, 6,
            auto=np.sqrt(search), room="valley", send=0.25, desc="far search parties at every night of the time-lapse (the torch beams): wordless shouts, murmur, brush"),
        Bed("bulb_hum", B["trav_in0"], B["trav_lightOff"] + 8, lambda n, r, t0: G.pan_t(G.bulb_hum(n, r), seg(curve(trav_pan()), t0, n)), -41, 4, 6,
            desc="the faint hum of the traveler's flashlight while the beam is on"),
        # ---- shot 5: the night glade, the rise, the sky
        Bed("night_jungle_5", B["seg_lastOrder"], R_CAN1 + 6, lambda n, r, t0: G.amb_loop("night_jungle", n, r), -25, 14, 16, room="jungle", send=0.1,
            desc="REAL night_jungle.mp3 loop by the lamp (crickets, frogs), until the camera clears the canopy"),
        Bed("frogs_5", B["seg_lastOrder"], R_CAN0, lambda n, r, t0: G.frogs(n, r, 0.8, ("tok", "croak")) * 0.6, -33, 14, 16, room="jungle", send=0.15,
            desc="a few close frogs (synth) around the glade"),
        Bed("lamp_5", B["seg_lastOrder"], R_CAN1, lambda n, r, t0: G.lamp_hiss(n, r, 0.8), -30, 20, 10, auto=lamp5_auto(),
            desc="the kerosene lamp on the stump (gain from the camera's distance to it)"),
        Bed("night_jungle_sky", R_CAN0, TOTAL, lambda n, r, t0: G.lp(G.amb_loop("night_jungle", n, r), 3000, 2), -29, 24, 0,
            desc="REAL night_jungle.mp3, far below now (darkened): the crickets stay with the night sky to the end"),
        Bed("night_air", R_CAN0 + 4, TOTAL, lambda n, r, t0: G.night_air(n, r), -30, 26, 0,
            desc="open night air high over the island, distant surf below (fades with the end)"),
    ]
    return L


def curve_frames(v):
    return np.asarray(v, float)


def trav_pan():
    p = np.zeros(TOTAL)
    for f in range(B["seg_traveler"], B["seg_lastOrder"]):
        w = BT.F["travWalk"][f]
        if w:
            p[f] = pos_of(f, np.array(w["pos"]) + [0, 1.0, 0])[1]
    return p


# ================================================================ events
def shot12_cues():
    C = []
    add = C.append
    g1 = BT.d["ground1"]
    c0 = height_cross(g1, 34, 0, B["s12_cut"], False)
    c1 = height_cross(g1, 7, 0, B["s12_cut"], False)
    slaps = [height_cross(g1, h, 0, B["s12_cut"], False) for h in (27, 18, 11)]
    for f, p in ((13, 0.55), (34, -0.45)):
        add(Cue(f, "seabird", "a far tern over the morning sea", g0(lambda f=f: G.seabird(rng(100 + f))), -27, p=p))
    dur = fr(c1 - c0) + 0.4
    add(Cue(c0, "canopy_rush", f"diving through the crowns (height 34 -> 7 m, frames {c0}-{c1}): leaf rush + body, leaf slaps at {slaps}",
            g0(lambda: G.canopy_rush(rng(110), dur, [(fr(s - c0), p) for s, p in zip(slaps, (-0.5, 0.6, -0.3))])), -14, room="jungle", send=0.1))
    add(Cue(B["s12_eyes"] - 6, "fly_pass", "a small fly buzzes past in the stillness", g0(lambda: fly_pass(rng(120))), -37, room="jungle", send=0.2))
    a = B["s12_push"]
    add(Cue(B["s12_cut"], "pupil_whoosh", "'In 1944': deep whoosh pulling into the pupil, crescendo into the dark (anchor = the cut)",
            lambda: (G.pupil_whoosh(rng(130), fr(B["s12_cut"] - a)), fr(B["s12_cut"] - a)), -12, bus="hits"))
    add(Cue(B["s12_cut"] - 9, "dark_tone", "inside the eye: a silence-like low tone (41 Hz + octave) bridging into the night beach",
            g0(lambda: G.dark_tone(rng(131), 2.4)), -20, bus="hits"))
    # ---- the beach: the officer's presence, the hand on the shoulder, into the lantern flame
    pO, pA = 0.3, -0.3
    add(Cue(B["s12_order"] - 6, "boots_sand", "the officer shifts his boots in the sand as he begins the order", g0(lambda: G.sand_shift(rng(140), 1.0)), -24, p=pO))
    add(Cue(B["s12_order"] - 2, "coat_rustle", "his uniform rustles as he turns to the young soldier", g0(lambda: G.cloth(rng(141), 0.5, 1.0, 0.9, 0.3)), -27, p=pO))
    add(Cue(B["s12_never"], "nod_cloth", "'never': the officer's firm nod (collar / cloth)", g0(lambda: G.cloth(rng(142), 0.35, 1.0, 1.0)), -28, p=pO))
    add(Cue(B["s12_never"] + 24, "heels_sand", "the young soldier answers with a nod, boots settling in the sand", g0(lambda: G.sand_shift(rng(143), 0.7, 0.22)), -27, p=pA))
    add(Cue(B["s12_promise"] + 2, "sleeve_reach", "'a promise': the officer's sleeve as he reaches for the shoulder", g0(lambda: G.cloth(rng(144), fr(B["s12_hand"] - B["s12_promise"]), 1.0, 1.0)), -26, p=0.1))
    add(Cue(B["s12_hand"], "hand_shoulder", "the hand settles on the soldier's shoulder (soft fabric pat)", g0(lambda: G.hand_pat(rng(145))), -20, p=-0.1))
    add(Cue(B["s12_hand"] + 8, "glance_cloth", "the soldier glances at him", g0(lambda: G.cloth(rng(146), 0.3, 0.8, 1.1)), -30, p=pA))
    add(Cue(B["s12_hand"] + 22, "boots_sand_2", "a last small shift of boots in the sand", g0(lambda: G.sand_shift(rng(147), 0.6, 0.2)), -29, p=pO))
    fa = B["s12_lantern"]
    add(Cue(B["seg_years"], "flame_swell", "the push into the lantern flame: roar swells to the frame-filling glow (anchor = the hand-off)",
            lambda: (G.flame_swell(rng(150), fr(B["seg_years"] - fa) + 0.05), fr(B["seg_years"] - fa) + 0.05), -15, bus="hits"))
    return C


def fly_pass(r, dur=1.6):
    n = ns(dur)
    t = np.arange(n) / SR
    f = 190 * (1 + 0.04 * G.smooth_noise(n, r, 4.0)) * (1.04 - 0.08 * t / dur)
    y = sum(np.sin(k * G.phase(f)) / k ** 1.3 for k in range(1, 12)) * (1 + 0.3 * G.smooth_noise(n, r, 25.0))
    y = bp(y + 0.15 * bp(r.standard_normal(n), 400, 3000, 1), 300, 4000, 1) * np.sin(np.pi * t / dur) ** 2
    p = -0.8 + 1.6 * t / dur
    return G.pan_t(y, p)


def shot34_cues():
    C = []
    add = C.append
    # ---- the hand-off into the campfire
    add(Cue(B["seg_years"], "fire_take", "out of the flame: the campfire's own soft 'whoomp' as the orbit pulls back", g0(lambda: G.fire_flare(rng(200), 1.0, 1.4)), -18,
            room="jungle", send=0.1))
    # ---- the planes and the papers
    add(Cue(B["s34_planes"] - 14, "plane_far", "'planes dropped thousands of papers': a far propeller plane passing above the canopy (unseen)",
            g0(lambda: G.plane_far(rng(210), 5.8, 76.0, 0.05)), -29, p=0.15, room="valley", send=0.15))
    add(Cue(B["s34_planes"] + 22, "plane_far_2", "a second plane, further off", g0(lambda: G.plane_far(rng(211), 5.0, 83.0, 0.04)), -33, p=-0.35, room="valley", send=0.15))
    pf0, pf1 = B["s34_planes"] + 2, B["s34_catchF"] + 120
    dens = np.zeros(TOTAL)
    t = np.arange(TOTAL)
    dens = np.clip((t - pf0) / 34, 0, 1) * np.clip(1 - (t - (B["s34_planes"] + 120)) / 110, 0.0, 1)
    dd = dens[pf0:pf1]
    add(Cue(pf0, "papers_falling", "thousands of papers drifting down through the firelight: flutter texture, near sheets fluttering past, soft landings",
            g0(lambda: G.papers_falling(ns(fr(pf1 - pf0)), rng(220), np.interp(np.arange(ns(fr(pf1 - pf0))) / SR, np.arange(len(dd)) / FPS, dd))), -19,
            room="jungle", send=0.08))
    hp0 = B["s34_catchF"] - 46
    add(Cue(hp0, "paper_drift", "one sheet flutters down toward his hands", g0(lambda: G.paper_flutter_one(rng(225), fr(46), 5.5)), -24))
    add(Cue(B["s34_catchF"], "paper_catch", "he catches it: crisp crumple + tension snap", lambda: G.paper_catch(rng(226)), -14))
    add(Cue(B["s34_catchF"] + 4, "paper_read", "reading it: small crinkles and rustles", g0(lambda: G.paper_handle(rng(227), fr(B["s34_wind"] - B["s34_catchF"] - 4), 1.0, 5)), -25))
    add(Cue(B["s34_release"], "paper_flick", "'so he called it a trick': wind-up rustle and the flick into the fire", lambda: G.paper_flick(rng(228)), -15))
    add(Cue(B["s34_inFire"], "fire_flare", "the paper lands in the fire: flare 'fwoomp', roar surge, crackle burst", g0(lambda: G.fire_flare(rng(229), 1.0)), -12,
            room="jungle", send=0.1, p=fire_p(B["s34_inFire"])))
    add(Cue(B["s34_inFire"] + 2, "paper_burn", "the sheet curls and burns away", g0(lambda: G.paper_burn(rng(230), 1.2)), -21, p=fire_p(B["s34_inFire"])))
    # ---- the father and brother at the jungle edge by the kerosene lantern the father holds (shots34_family.tsx): wordless calls, echoing
    fam = BT.d["FAM"]
    fc = BT.fr["famCall"]
    peaks = [f for f in range(1, TOTAL - 1) if fc[f] > 0.9 and fc[f] >= fc[f - 1] and fc[f] >= fc[f + 1]]
    calls = [("brother", peaks[0] - 2, 1.0, (175, 220, 160), ("o", "o", "i", "i")), ("father", peaks[1] - 1, 0.85, (140, 180, 130), ("o", "o", "i")),
             ("brother", peaks[3] - 2, 0.95, (180, 225, 170), ("a", "o", "i")), ("father", peaks[4] - 1, 1.0, (145, 185, 128), ("o", "o", "o", "i")),
             ("brother", peaks[6] - 2, 1.5, (170, 215, 140), ("o", "o", "o", "i", "i"))]
    for k, f in enumerate((B["fam_in"] + 14, peaks[1] - 6, peaks[4] - 6, peaks[7] + 10)):
        dc, pp, _ = pos_of(f, np.array(fam["father"]) + [0, 0.8, 0])
        add(Cue(f, "lantern_creak", f"the lantern's wire handle creaks as the father moves (creak {k + 1})", g0(lambda k=k, dc=dc: G.dist_filter(G.lantern_creak(rng(236 + k)), dc, 4.0)),
                -27 + dist_db(dc, 6.0, -8, 3), p=pp * 0.7, room="valley", send=0.15))
    for k, (who, f, d, f0, vw) in enumerate(calls):
        dc, pp, _ = pos_of(f, np.array(fam[who]) + [0, 1.4, 0])
        if who == "brother":
            gen = (lambda k=k, d=d, f0=f0, vw=vw, dc=dc: G.valley_echo(G.dist_filter(G.loudspeaker_call(rng(240 + k), d, f0, vw), dc, 4.0), rng(250 + k)))
            desc = f"the brother calls through the megaphone (call {k + 1}: a wordless 'o-oi', no words), echoing off the hills"
        else:
            gen = (lambda k=k, d=d, f0=f0, vw=vw, dc=dc: G.valley_echo(G.dist_filter(G.cupped_call(rng(240 + k), d, f0, vw), dc, 4.0), rng(250 + k),
                                                                   ((0.45, 0.4, -0.5), (0.98, 0.25, 0.5), (1.6, 0.14, -0.2))))
            desc = f"the father calls with a cupped hand (call {k + 1}: wordless, no words), echoing"
        add(Cue(f, f"call_{who}", desc, g0(gen), -21 + dist_db(dc, 6.0, -8, 3), p=pp * 0.8, room="valley", send=0.4, lpf=3000))
    add(Cue(B["s34_away"], "turn_away", "he turns away from the voices (cloth, leaves under him)",
            g0(lambda: G.addm(G.cloth(rng(290), 0.7, 1.0, 1.0, 0.2), 0.4 * G.leaves(ns(0.7), rng(291), 300, 1500, 6000, 0.3))), -24, p=hero_p(B["s34_away"])))
    # ---- the time-lapse on "search parties hunted him for decades": a soft swish on every day <-> night switch
    for k, (f, up) in enumerate(lapse_switches()):
        add(Cue(f, "lapse_switch", f"time-lapse switch {k + 1} ({'night -> day' if up else 'day -> night'}): a soft air swish",
                g0(lambda k=k, up=up: G.lapse_whoosh(rng(280 + k), 0.4, up)), -25, room="jungle", send=0.1))
    # ---- "two of his men were shot": a pale flash, the logs empty - a breath (no gunshots; the hollow notes are in the music)
    add(Cue(B["s34_flip"], "flash_breath", "'were shot': a soft breath swelling into the pale flash and sighing away as the two logs are empty",
            lambda: G.breath_swell(rng(295)), -19, room="jungle", send=0.2))
    # ---- the crane up over the empty logs, the newspaper, the path
    add(Cue(G_frame(B["crane_up0"]), "crane_air", "the camera cranes up over the ring of logs", g0(lambda: G.turn_air(rng(300), fr(B["crane_up1"] - B["crane_up0"]) + 0.3, 250, 900)), -31))
    nf0 = B["s34_japan"] - 24
    nd = fr(B["s34_japan"] + 12 - nf0)
    add(Cue(nf0, "newspaper_in", "'Japan declared him dead': the torn newspaper tumbles in on the wind and lands at his feet",
            g0(lambda: G.pan_t(G.newspaper_tumble(rng(310), nd), np.linspace(-0.7, 0.0, ns(nd)))), -18, room="jungle", send=0.08))
    add(Cue(B["s34_dead"], "paper_ignite", "it catches fire at the edge of the embers", lambda: G.paper_ignite(rng(311)), -17, p=-0.1))
    add(Cue(B["s34_dead"] + 6, "fire_flare_2", "the fire flares as it burns", g0(lambda: G.fire_flare(rng(312), 0.8, 1.3)), -19, room="jungle", send=0.08))
    add(Cue(B["s34_dead"] + 2, "news_burn", "the newspaper curls and burns away", g0(lambda: G.paper_burn(rng(313), fr(54))), -19, p=-0.1))
    add(Cue(B["crane_low1"] + 6, "crane_out", "down and out through the gap toward the village path", g0(lambda: G.turn_air(rng(314), fr(B["crane_down1"] - B["crane_low1"]) + 0.3, 200, 800)), -31))
    # ---- shot 4: the traveler
    f0 = B["trav_in0"]
    w0 = BT.F["travWalk"][f0]
    dT, pT, _ = pos_of(f0, np.array(w0["pos"]) + [0, 1.0, 0])
    add(Cue(f0, "torch_on", "a flashlight clicks on up the dark path", g0(lambda: G.flashlight_click(rng(400), True)), -17 + dist_db(dT, 2.0, -12, 0), p=pT, room="jungle", send=0.25))
    steps = BT.footfalls("traveler", f0, B["trav_stop"] + 2)
    for k, (ff, w, p3, side) in enumerate(steps):
        f = int(ff)
        d, pp, front = pos_of(f, p3 + [0, 0.1, 0])
        add(Cue(f, "trav_step", f"the traveler's footsteps up the path (step {k + 1}/{len(steps)}, {d:.1f} m)",
                g0(lambda k=k, d=d, w=w: G.dist_filter(G.addm(G.footstep_leaves(rng(410 + k), 0.6 + 0.4 * w, 0.8, 1.0), G.gear_rattle(rng(430 + k), 0.25, 0.25) if k % 2 else 0), d, 2.0)),
                -19 + dist_db(d, 2.0, -16, 3), p=pp, dt=(ff - f) / FPS, room="jungle", send=0.12))
    sp = BT.F["travWalk"][B["trav_stop"]]["pos"]
    dS, pS, _ = pos_of(B["trav_stop"], np.array(sp) + [0, 0.6, 0])
    add(Cue(B["trav_stop"] - 4, "trav_scuff", "he stops at the fire (a last scuffing half-step)", g0(lambda: G.footstep_leaves(rng(450), 0.5, 0.4, 0.9)), -24 + dist_db(dS, 2.0, -8, 3), p=pS))
    add(Cue(B["trav_lightOff"] - 2, "torch_off", "the flashlight clicks off", g0(lambda: G.flashlight_click(rng(451), False)), -21 + dist_db(dS, 2.0, -8, 3), p=pS))
    add(Cue(B["trav_sit1"] - 2, "trav_sit", "he sits down on the ground across the fire (cloth, backpack, leaves)", lambda: G.sit_leaves(rng(452)), -20 + dist_db(dS, 2.0, -8, 3), p=pS))
    add(Cue(B["trav_sit1"] + 4, "trav_pack", "his backpack settles (buckles, canvas)", g0(lambda: G.gear_rattle(rng(453), 0.8, 0.4, 0.7)), -26 + dist_db(dS, 2.0, -8, 3), p=pS))
    add(Cue(B["dolly_t0"] + 4, "dolly_air", "the slow dolly between the two faces, past the flames", g0(lambda: G.turn_air(rng(460), fr(B["dolly_t1"] - B["dolly_t0"]), 200, 700)), -34))
    add(Cue(B["s34_only"] - 4, "head_shake", "'only my commander…': he shakes his head (collar, stubble on cloth)", g0(lambda: G.cloth(rng(461), 0.45, 1.0, 0.9)), -25, p=hero_p(B["s34_only"])))
    add(Cue(B["s34_stop"] - 2, "head_still", "...and stops, still", g0(lambda: G.cloth(rng(462), 0.3, 0.7, 0.9)), -29, p=hero_p(B["s34_stop"])))
    add(Cue(B["s34_inP"] - 6, "turn_dark", "the camera turns off the fire into the dark jungle", g0(lambda: G.turn_air(rng(463), fr(B["seg_lastOrder"] - B["s34_inP"] + 10), 220, 1000)), -25))
    return C


def G_frame(f):
    return f


def hero_p(f):
    h = BT.F["heroHead"][f]
    return pos_of(f, h)[1] if h else 0.0


def fire_p(f):
    return pos_of(f, FIRE)[1] * 0.7


def overlay_cues():
    """the big centred YEAR (overlays.tsx; the DAYS counter and the shot-4 line were dropped): a soft card-flip + tick + faint
    RGB-split crackle on every visible year change (1944 in, 1945, ... 1974 a little fuller; none while the newspaper hides it)"""
    C = []
    add = C.append
    big = {B["ov_over"], B["s34_y1974"]}
    add(Cue(B["ov_yearIn"], "year_in", "'In 1944': the year rises in (flip + faint RGB split)", g0(lambda: G.year_flip(rng(540), 1.0, True)), -23, bus="hits"))
    hide = (B.get("ov_newsHide0", 10 ** 9), B.get("ov_newsHide1", -1))
    for k, f in enumerate(BT.years):
        if hide[0] <= f < hide[1]:
            continue                                            # the year label is hidden while the newspaper is on screen
        b = f in big
        add(Cue(f, "year_flip", f"the year flips (change {k + 1}/{len(BT.years)})" + (" - 1945 / 1974" if b else ""),
                g0(lambda k=k, b=b: G.year_flip(rng(500 + k), 1.0, b)), -23 if b else -27, bus="hits" if b else "main"))
    return C


def shot5_cues():
    C = []
    add = C.append
    s = B["seg_lastOrder"]
    add(Cue(s + 1, "leaf_brush", "out of the dark: pushing through the big elephant-ear leaves at the mouth of the trail", g0(lambda: G.leaf_slap(rng(600), 0.6)), -19, p=0.35))
    add(Cue(s + 11, "leaf_brush_2", "a second leaf slides off the lens", g0(lambda: G.leaf_slap(rng(601), 0.5)), -22, p=-0.4))
    steps = BT.footfalls("hero5", s, B["k5_walkStop"] + 4)
    for k, (ff, w, p3, side) in enumerate(steps):
        f = int(ff)
        d, pp, _ = pos_of(f, p3 + [0, 0.1, 0])
        add(Cue(f, "hero_step", f"the old soldier's footsteps up the night trail (step {k + 1}, {d:.1f} m; worn boots on damp leaves, rifle at port arms)",
                g0(lambda k=k: G.addm(G.footstep_leaves(rng(610 + k), 1.0, 1.0, 0.9, 0.4), G.gear_rattle(rng(630 + k), 0.3, 0.2))), -18 + dist_db(d, 3.0, -8, 3), p=pp,
                dt=(ff - f) / FPS, room="glade", send=0.12))
    lastF = steps[-1][0] if steps else s
    add(Cue(int(lastF) + 14, "hero_settle", "he slows and stops in front of the old man", g0(lambda: G.footstep_leaves(rng(650), 0.55, 0.6, 0.7, 0.4)), -23, p=0.05, room="glade", send=0.12))
    add(Cue(B["s5_oldMan"] + 6, "officer_coat", "the old commander in his coat (a small movement)", g0(lambda: G.cloth(rng(651), 0.5, 1.0, 0.8, 0.8)), -29, p=-0.15))
    add(Cue(B["k5_ordS"] + 2, "rifle_down_cloth", "the rifle comes down to his side (cloth, sling)", g0(lambda: G.addm(G.gear_rattle(rng(652), 0.8, 0.35), G.cloth(rng(653), 0.35, 0.5))), -24, p=0.1))
    add(Cue(B["k5_ordE"] - 1, "rifle_butt", "the rifle butt meets the ground at order arms", g0(lambda: G.rifle_ground(rng(654))), -18, p=0.12, room="glade", send=0.1))
    add(Cue(B["k5_salE"] - 1, "salute_snap", "'flew to the jungle': the salute - sleeve up, crisp cloth snap at the brow", lambda: G.cloth_snap(rng(655)), -15, p=0.05))
    add(Cue(B["k5_nod"], "officer_nod", "the old man answers with a small nod (coat collar)", g0(lambda: G.cloth(rng(656), 0.4, 0.8, 0.8, 0.6)), -29, p=-0.15))
    add(Cue(B["k5_readS"], "paper_up", "the folded order comes out of the coat (coat rustle, paper)", g0(lambda: G.addm(G.cloth(rng(657), 0.6, 0.8, 0.9, 0.7), G.paper_handle(rng(658), 0.6, 0.6, 8))), -24,
            p=-0.15))
    add(Cue(B["k5_salDownS"], "salute_down", "the salute comes down", g0(lambda: G.cloth(rng(659), 0.4, 0.8, 1.0)), -28, p=0.05))
    add(Cue(B["k5_openS"], "paper_unfold", "'one last order': the paper unfolds (stiff crackle, flattening pop)", g0(lambda: G.paper_unfold(rng(660), fr(B["k5_openE"] - B["k5_openS"]))), -14,
            p=-0.15))
    add(Cue(B["k5_openE"] + 4, "paper_hold", "he reads it ('stop fighting'), the sheet trembling slightly", g0(lambda: G.paper_handle(rng(661), fr(B["k5_lowerS"] - B["k5_openE"] - 4), 0.6, 4)), -28, p=-0.15))
    add(Cue(B["k5_lowerS"], "paper_lower", "the paper lowers", g0(lambda: G.paper_handle(rng(662), 0.7, 0.8, 10)), -26, p=-0.15))
    add(Cue(B["k5_layS"], "squat_cloth", "'the soldier finally laid down his rifle': he squats (ragged cloth, knees)", g0(lambda: G.cloth(rng(663), fr(B["k5_layE"] - B["k5_layS"]), 0.9, 0.9, 0.3)), -23,
            p=0.05))
    add(Cue(B["k5_layS"] + 18, "knee_leaves", "a knee on the leaf litter", g0(lambda: G.footstep_leaves(rng(664), 0.6, 0.4, 1.0, 0.4)), -24, p=0.05))
    add(Cue(B["k5_release"] + 1, "rifle_lay", "the rifle laid on the ground: a clear, gentle wooden thunk + metal clink + leaves", g0(lambda: G.rifle_lay(rng(665))), -11, p=0.0,
            room="glade", send=0.15, bus="hits"))
    add(Cue(B["k5_riseS"] + 3, "stand_up", "he stands up slowly, head bowed", g0(lambda: G.cloth(rng(666), fr(B["k5_riseE"] - B["k5_riseS"]), 0.8, 0.9, 0.3)), -26, p=0.05))
    add(Cue(B["k5_riseE"] - 4, "stand_step", "a foot shifts on the leaves", g0(lambda: G.footstep_leaves(rng(667), 0.5, 0.4, 0.8, 0.4)), -27, p=0.05))
    # ---- the rise through the canopy into the night sky
    g5 = BT.d["ground5"]
    r0 = height_cross(g5, 4, B["rise0"], TOTAL, True)
    c0 = height_cross(g5, 8, B["rise0"], TOTAL, True)
    c1 = height_cross(g5, 33, B["rise0"], TOTAL, True)
    slaps = [height_cross(g5, h, B["rise0"], TOTAL, True) for h in (11, 18, 26)]
    add(Cue(B["rise0"] + 10, "rise_air", "'One promise kept him…': the camera starts to rise", g0(lambda: G.turn_air(rng(670), fr(c0 - B["rise0"] - 4), 180, 700)), -30))
    dur = fr(c1 - c0) + 0.5
    add(Cue(c0 - 3, "canopy_rise", f"up through the crowns (8 -> 33 m, frames {c0}-{c1}): leaves rush, slaps at {slaps}, out into open night air",
            g0(lambda: G.canopy_rush(rng(671), dur, [(fr(sl - c0 + 3), p) for sl, p in zip(slaps, (0.45, -0.55, 0.3))])), -16, room="jungle", send=0.1))
    # ---- the name unlock (reveal.tsx REVEAL_TIMES) + the photo card
    R0, L0, L1, CL = B["rv_R0"], B["rv_LOCK0"], B["rv_LOCK1"], B["rv_CLICK"]
    add(Cue(R0, "decrypt_boot", "'His name was…': the encrypted line boots up (glitch burst, RGB tearing)", g0(lambda: G.glitch_burst(rng(700), 0.33, 1.0, 1900)), -17, bus="hits", room="sky", send=0.15))
    for k, f in enumerate((R0 + 21, R0 + 29)):
        add(Cue(f, "decrypt_hiccup", f"decrypt hiccup {k + 1}", g0(lambda k=k: G.glitch_burst(rng(701 + k), 0.1, 0.8, 2400)), -23, bus="hits"))
    add(Cue(R0 + 2, "decrypt_chatter", "scrambled characters cycling: digital chatter thinning out as the letters lock",
            g0(lambda: G.decrypt_chatter(rng(705), fr(L1 - R0 - 2) + 0.03, 34, 10)), -20, bus="hits", room="sky", send=0.1))
    name = "HIROO ONODA"
    idx = [sum(1 for c in name[:i] if c != " ") for i in range(len(name))]
    locks = sorted({int(math.floor(L0 + (k * (L1 - L0)) / 9 + (1 if k % 3 == 1 else 0) + 0.5)) for i, k in enumerate(idx) if name[i] != " "})
    penta = [698.46, 783.99, 880.0, 1046.5, 1174.66, 1396.91, 1567.98, 1760.0, 2093.0, 2349.32]   # F major pentatonic up (piano key)
    for k, f in enumerate(locks):
        add(Cue(f, "letter_lock", f"letter {k + 1}/{len(locks)} locks in (tick + ping, rising)", g0(lambda k=k: G.letter_lock(rng(710 + k), penta[min(k, 9)])), -24 + 0.3 * k,
                p=-0.35 + 0.07 * k, bus="hits", room="sky", send=0.15))
    add(Cue(CL, "padlock_click", "the padlock CLICKS open (shackle snap, spring ring)", lambda: G.padlock_click(rng(730)), -10, bus="hits", room="sky", send=0.15))
    add(Cue(CL, "low_hit", "...and a low hit as HIROO ONODA locks in", g0(lambda: G.low_hit(rng(731), 43.65)), -14, bus="hits", room="sky", send=0.2))
    D0, D1 = B["rv_DATE0"], B["rv_DATE1"]
    add(Cue(D0, "date_chatter", "1922–2014 decrypts under the name (softer chatter)", g0(lambda: G.decrypt_chatter(rng(735), fr(D1 - D0) + 0.05, 26, 12, 2000, 6000)), -26, bus="hits"))
    for i in range(9):
        f = int(math.floor(D0 + 2 + (i * (D1 - D0 - 2)) / 8 + 0.5))
        add(Cue(f, "date_lock", f"date digit {i + 1}/9 locks", g0(lambda i=i: G.tick(rng(740 + i), 2600 + 120 * i, 0.8, 0.025)), -29, bus="hits"))
    C0, C1 = B["rv_CARD0"], B["rv_CARD1"]
    add(Cue(C0, "card_slide", "the 1944 photograph slides in as an archive card (paper swish, settling tap)", g0(lambda: G.card_slide(rng(750), fr(C1 - C0))), -18, room="sky", send=0.1))
    add(Cue(C1 + 2, "shutter", "a soft old leaf-shutter click + faint flash as it settles", g0(lambda: G.shutter_soft(rng(751))), -16, room="sky", send=0.15))
    add(Cue(C1 + 8, "photo_shimmer", "the light sweep across the photo (very soft glass shimmer)", g0(lambda: G.shimmer(rng(752), 1.0)), -29, room="sky", send=0.3))
    return C


def cues():
    return shot12_cues() + shot34_cues() + overlay_cues() + shot5_cues()


# ================================================================ render
ROOMS = {
    "jungle": dict(rt60=1.1, seed=31, pre=0.012, hf=1.8, early=[(0.023, 0.35, -0.5), (0.041, 0.3, 0.55), (0.067, 0.22, -0.1)]),
    "valley": dict(rt60=2.8, seed=32, pre=0.05, hf=1.6, early=[(0.21, 0.35, -0.6), (0.43, 0.25, 0.6)]),
    "glade": dict(rt60=0.9, seed=33, pre=0.01, hf=1.7, early=[(0.018, 0.35, -0.4), (0.033, 0.3, 0.45)]),
    "sky": dict(rt60=2.6, seed=34, pre=0.03, hf=1.0, early=[(0.05, 0.3, -0.5), (0.09, 0.25, 0.5)]),
}
BED_OFFSET, EVENT_OFFSET = 10.0, 7.0     # dB on every bed / event level above (the whole design sits this much closer to the voice)
TRIM_REQ = {"main": 2.0, "hits": 3.0}   # min LU the voice stays above each event (speech band, pre-duck) on spoken words
SPEECH_BAND = (250.0, 5000.0)
TRIM_MAX = 12.0
BUS_CEIL = 10 ** (-9 / 20)              # SFX bus sample ceiling before the master gain
PEAK_CAP = 10 ** (-12 / 20)             # max sample peak of one event before the master gain (~ +7 dB)
END_FADE = 1.5                          # s: the gentle tail into the last frame (no abrupt cut)


def source_hash():
    h = hashlib.sha1()
    for f in ("sfx_onoda.py", "sfx_onoda_gen.py", "dsp.py", "beats_onoda.py"):
        h.update(open(os.path.join(HERE, f), "rb").read())
    h.update(open(beats_onoda.CACHE, "rb").read())
    return h.hexdigest()[:12]


def soft_clip(x, c, knee=0.6):
    """transparent below knee * c, smooth tanh shoulder up to c (a safety net for stray sample peaks)"""
    k = knee * c
    a = np.abs(x)
    over = a > k
    y = x.copy()
    y[over] = np.sign(x[over]) * (k + (c - k) * np.tanh((a[over] - k) / (c - k)))
    return y


def bed_gate(a, b, xa, xb):
    """equal-power gain over the video for a bed on frames [a, b) with xa / xb frame fades (centred on a / b)"""
    t = np.arange(N) / SR * FPS
    up = np.clip((t - (a - xa / 2)) / max(xa, 1e-6), 0, 1) if a > 0 else np.ones(N)
    dn = 1 - np.clip((t - (b - xb / 2)) / max(xb, 1e-6), 0, 1) if b < TOTAL else np.ones(N)
    return np.sqrt(np.minimum(up, dn))


def render(v_ref, log=print, vmom=None, vmask=None):
    """v_ref = integrated loudness of the voice (as stereo); vmom / vmask = the voice's speech-band momentary loudness
    (10 ms hop, window centres at 0.2 + i * 0.01 s) and the spoken-word mask, for the auto trim.
    Returns ({'main', 'hits'} stereo buses, cue list)."""
    C = cues()
    bus = {"main": np.zeros((2, N)), "hits": np.zeros((2, N))}
    sends = {k: np.zeros((2, N)) for k in ROOMS}
    BL = []
    for bd in beds():
        pad = 0.4
        t0 = bd.a / FPS - pad
        n = ns((bd.b - bd.a) / FPS + 2 * pad)
        y = st(bd.gen(n, rng(zlib.crc32(bd.name.encode())), t0))
        y = y * dbg(v_ref + bd.lvl + BED_OFFSET - integrated(y))
        x = np.zeros((2, N))
        place(x, y, t0)
        x *= bed_gate(bd.a, bd.b, bd.fin, bd.fout)[None, :]
        if bd.auto is not None:
            x *= curve(bd.auto)[None, :]
        bus["main"] += x
        if bd.room and bd.send:
            sends[bd.room] += bd.send * x
        c = Cue(bd.a, f"bed_{bd.name}", f"{bd.desc} (frames {bd.a}-{bd.b})", None, bd.lvl, room=bd.room, send=bd.send, kind="bed")
        c.measured = bd.lvl
        BL.append(c)
        log(f"  bed {bd.name} {bd.a}-{bd.b}")
    log(f"beds done ({len(BL)})")
    for c in C:
        x, anchor = c.gen()
        x = np.asarray(x, float)
        x = pan(x, c.p) if x.ndim == 1 else x
        t0 = c.t - anchor
        if c.cut is not None:
            k = ns(c.cut - t0)
            if 0 < k < x.shape[1]:
                x = fades(x[:, :k], 0.0, 0.03)
        if c.lpf:
            x = lp(x, c.lpf, 1)
        cur = momentary_max(x)
        if np.isfinite(cur):
            x = x * dbg(v_ref + c.lvl + EVENT_OFFSET - cur)
        pk = np.abs(x).max()
        if pk > PEAK_CAP:                                       # clicks / ticks have a huge crest factor: keep them off the limiter
            c.trim = 20 * np.log10(PEAK_CAP / pk)
            x = x * (PEAK_CAP / pk)
        else:
            c.trim = 0.0
        if vmom is not None:
            me = momentary(bp(x, *SPEECH_BAND, 2))
            i = np.round((t0 + np.arange(len(me)) * 0.01) / 0.01).astype(int)
            ok = (i >= 0) & (i < len(vmom))
            if ok.any():
                sel = ok.copy()
                sel[ok] = vmask[i[ok]] & (me[ok] > -70)
                if sel.any():
                    marg = vmom[i[sel]] - me[sel]
                    worst = float(np.min(marg)) if x.shape[1] < ns(1.2) else float(np.percentile(marg, 3))
                    need = TRIM_REQ[c.bus] - worst
                    if need > 0:
                        tr = -min(need, TRIM_MAX)
                        c.trim += tr
                        x = x * dbg(tr)
        c.measured = momentary_max(x) - v_ref
        place(bus[c.bus], x, t0)
        if c.room and c.send > 0:
            place(sends[c.room], c.send * x, t0)
    log(f"events done ({len(C)}, {sum(1 for c in C if c.trim < 0)} auto-trimmed)")
    for k, s in sends.items():
        if np.abs(s).max() > 0:
            bus["main"] += 0.6 * convolve_st(s, make_ir(**ROOMS[k]))
    tail = np.ones(N)
    k0 = N - ns(END_FADE)
    tail[k0:] = (0.5 + 0.5 * np.cos(np.pi * np.arange(N - k0) / (N - k0))) ** 1.5
    for k in bus:
        bus[k] = soft_clip(hp(bus[k], 25, 2), BUS_CEIL) * tail[None, :]
        bus[k] = fades(bus[k], 0.002, 0.003)
    return bus, BL + C


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:  # noqa
        pass
    import mix_onoda
    from dsp import write_wav
    v = st(mix_onoda.voice_for_mix())
    buses, C = render(integrated(v), print)
    os.makedirs(AUD, exist_ok=True)
    write_wav(os.path.join(AUD, "sfx.wav"), buses["main"] + buses["hits"])
    for c in sorted(C, key=lambda c: c.t):
        print(f"{c.t:7.3f}  {c.frame:5d}  {c.name:<16} {c.lvl:+4.0f} {c.trim:+5.1f}  {c.desc}")
    print(f"wrote {os.path.join(AUD, 'sfx.wav')} (dry, before ducking; run mix_onoda.py for the mix)")


if __name__ == "__main__":
    main()
