# Video 03 "Yamaguchi" SFX: every sound effect + ambience bed as a cue list timed to the edit (engine copied from
# sfx_mona.py). Tone (hard, owner + brief): respectful and serious - NO explosion booms, no screams; each flash is a low
# swelling pressure rumble with an airy rise while the world drops out under it, each cloud a deep rumble far away, the
# shock wave a gust of wind with dust, leaves and papers.
# KEY ACTIONS ARE REAL RECORDINGS (owner, DECISIONS.md "Звуки — всерьёз"): Kenney CC0 (stamp thump, steps, latches,
# doors, wood, glass, cloth, paper) + ElevenLabs SFX v3 (cicadas, tram, shock-wave gust, office windows, steam train).
# Beds and small things are synthesized (sfx_yama_gen.py + the video-01 / 02 kits).
# Timing: beats_yama.py. Every cue takes the shot files' own beat when the edit exports it (HOOK, BB, BR, CB, END,
# REVEAL_TIMES, the shot table, the walkers' heel strikes) and otherwise falls back to its word anchor
# (beat("bb_tear", "last-8")), so a re-timed edit is one `--dump` away.
# Levels: an EVENT's level is its max momentary loudness in LU vs the voice's integrated loudness; a BED's level is its
# integrated loudness vs the voice (before its automation curve). Every event is auto-trimmed so the voice stays on top.
#   python tools/audio/sfx_yama.py   -> videos/03-yamaguchi/audio/sfx.wav (dry, before ducking) + cue printout
import hashlib
import math
import os
import sys
import zlib
import numpy as np
from dsp import SR, ns, rng, dbg, lp, hp, bp, pan, st, place, fades, make_ir, convolve_st, momentary, momentary_max, integrated
import sfx_mona_gen as G
import sfx_yama_gen as Y
import beats_yama

BT = beats_yama.Beats()
B = BT.B
FPS = beats_yama.FPS
DUR = BT.DUR
N = ns(DUR)
HERE = os.path.dirname(os.path.abspath(__file__))
AUD = beats_yama.AUD
TOTAL = BT.TOTAL
SEG = BT.SEG
at, beat = BT.at, BT.beat


def fr(f):
    return f / FPS


class Cue:
    def __init__(self, frame, name, desc, gen, lvl, p=0.0, room=None, send=0.0, bus="main", cut=None, lpf=None, dt=0.0, kind="event", fx=None, cap=None,
                 fout=0.03):
        self.frame, self.t = int(frame), frame / FPS + dt
        self.cap = cap                                     # dBFS sample-peak cap before the master gain (None = the bus default)
        self.name, self.desc, self.gen, self.lvl = name, desc, gen, lvl
        self.p, self.room, self.send, self.bus, self.cut, self.lpf, self.kind, self.fx = p, room, send, bus, cut, lpf, kind, fx
        self.fout = fout                                   # s: fade into the cut (cut = absolute frame)
        self.trim, self.measured = 0.0, None


class Bed:
    """(name, frames [a, b), gen(n, r, t0) -> stereo, level LU vs voice (integrated, before `auto`), fade-in / -out frames,
    auto = per-frame linear gain over the whole video (or None), room send)"""

    def __init__(self, name, a, b, gen, lvl, fin=8, fout=8, auto=None, room=None, send=0.0, desc=""):
        self.name, self.a, self.b, self.gen, self.lvl, self.fin, self.fout, self.auto = name, int(a), int(b), gen, lvl, fin, fout, auto
        self.room, self.send, self.desc = room, send, desc


def g0(fn):
    return lambda: (fn(), 0.0)


def dist_db(d, ref=2.0, lo=-24.0, hi=6.0):
    return float(np.clip(20 * math.log10(ref / max(d, 0.05)), lo, hi))


def curve(vals):
    """per-frame values -> per-sample over the whole video"""
    return np.interp(np.arange(N) / SR, np.arange(len(vals)) / FPS, np.asarray(vals, float))


def kf(pts):
    """per-frame linear automation from [(frame, gain)] keys (sorted, duplicates allowed)"""
    pts = sorted(pts, key=lambda p: p[0])
    return np.interp(np.arange(TOTAL), [p[0] for p in pts], [p[1] for p in pts])


# ================================================================ footsteps: the walkers of the edit, else a cadence
def footfalls_in(f0, f1, keys=None):
    out = []
    for sid, a, b, _x in BT.shots:
        if b <= f0 or a >= f1:
            continue
        for x in BT.footfalls(sid, None, 0.35, max(a, f0), min(b, f1)):
            if keys is None or any(x[4].startswith(k) for k in keys):
                out.append(x)
    return sorted(out, key=lambda x: x[0])


def steps(f0, f1, surface, shoe, lvl, ref=2.5, room=None, send=0.0, keys=None, swish=None, desc="", per=15.75, fall=None, lo=-14.0, seed=0, lpf=None):
    """footsteps on [f0, f1): from the walkers when the edit is loaded, else (fall = (first frame, last frame, pan)) a
    walking cadence every `per` frames"""
    C = []
    ff = footfalls_in(f0, f1, keys)
    src = "walker"
    if not ff and fall:
        a, b, pp = fall
        ff = [(float(f), 1.0, None, k % 2, "cadence") for k, f in enumerate(np.arange(a, b, per))]
        src = "cadence"
    for k, (fx, w, p3, side, key) in enumerate(ff):
        f = int(fx)
        if p3 is not None:
            d, pp, front = BT.rel(f, p3 + [0, 0.1, 0])
            g = dist_db(d, ref, lo, 4) - 3.0 * (1 - front)
        else:
            d, pp, g = ref, (fall[2] if fall else 0.0), 0.0
        rs = 1000 * seed + 17 * k + zlib.crc32(f"{f0}{key}".encode()) % 997

        def gen(rs=rs, w=w, d=d):
            r = rng(rs)
            x = G.rstep(r, surface, shoe, 0.75 + 0.25 * w)
            if swish:
                x = G.addm(x, swish(r) * 0.4)
            return G.dist_filter(x, d, ref * 0.8), 0.0
        C.append(Cue(f, "step", f"{desc}: step {k + 1}/{len(ff)} ({surface}, {src}, {key}, {d:.1f} m)", gen, lvl + g, p=pp * 0.85, room=room, send=send,
                     dt=(fx - f) / FPS, lpf=lpf))
    return C


def case_creak(r):
    """a carried fibre suitcase creaking on its handle with the step"""
    x = G.real(r.choice(["handleSmallLeather", "handleSmallLeather2"]), r.uniform(1.0, 1.25))
    return np.zeros(ns(0.1)) if x is None else hp(x, 500, 1) * 0.6


# ================================================================ the timeline (beat name if the edit exports it, else the word anchor)
def T():
    S = SEG
    t = dict(
        # 1-2 hook
        cloudL=beat("hook_cloudL", "two-3"), cloudR=beat("hook_cloudR", "bombs+2"), oneMan=beat("hook_oneMan", S["oneMan"]),
        # 3 bureau
        bureau=S["bureau"], roll0=beat("bb_roll0", "young-6"), roll1=beat("bb_roll1", "nagasaki#1+2"), cal=beat("bb_cal", "on#1-20"),
        tear=beat("bb_tear", "last-8"), shut=beat("bb_shut", "work-22"), bow=beat("bb_bow", "trip+6"),
        # 4 street + the stamp insert
        walk=S["walk"], stop0=beat("br_stop0", "realized-4"), stop1=beat("br_stop1", "realized+8"), stamp=beat("bb_stamp", "stamp#1"),
        press=beat("bb_press", "signature-8"), turn=S["turn"],
        # 5-6 the flash, the cloud, the wave
        flash1=beat("br_flash", "flashed#1"), bomb=S["bomb"], wave=beat("br_wave", "knocked-8"), knocked=beat("br_knocked", "knocked"),
        burned=beat("br_burned", "burned"), alive=beat("br_alive", "knocked+48"), aliveW=beat("br_aliveW", "alive"),
        # 7-11 (shotsC_beats CB)
        coast=beat("cb_coast", S["train"]), cabin=beat("cb_cabin", "home-2"), ninth=beat("cb_ninth", S["ninth"]), enter=beat("cb_enter", S["ninth"] + 4),
        look=beat("cb_look", "bandages-6"), tell=beat("cb_tell", S["boss"]), one=beat("cb_one", "bomb#2-12"), city=beat("cb_city", "whole-6"),
        boss=beat("cb_boss", "said-14"), crazy=beat("cb_crazy", "crazy"), window=beat("cb_window", S["window"]), flash2=beat("cb_flash", "flashed#2"),
        harbour=beat("cb_harbour", S["second"]), hit=beat("cb_hit", "hit"), after=beat("cb_after", "away#2-6"), survived=beat("cb_survived", "survived#2"),
        # 12-13 (shotsA_end END, reveal REVEAL_TIMES)
        rhyme=beat("end_rhyme", S["rhyme"]), press2=beat("end_press", "stamp#2"), coast2=beat("end_coast", "train#3-16"), name=beat("end_name", S["name"]),
        voiceEnd=B["voice_end"],
    )
    ve = t["voiceEnd"]
    R0 = beat("rv_R0", S["name"] + 1)
    t.update(R0=R0, LOCK0=beat("rv_LOCK0", R0 + 12), LOCK_T1=beat("rv_LOCK_T1", "tsutomu>-2"), LOCK_Y0=beat("rv_LOCK_Y0", "yamaguchi+1"),
             LOCK1=beat("rv_LOCK1", ve - 3), CLICK=beat("rv_CLICK", ve))
    t.update(DATE0=beat("rv_DATE0", t["CLICK"] + 4), DATE1=beat("rv_DATE1", t["CLICK"] + 15), CARD0=beat("rv_CARD0", ve + 8), CARD1=beat("rv_CARD1", ve + 20),
             SWEEP0=beat("rv_SWEEP0", ve + 52))
    t["card_dur"] = 26
    # the b4-stamp insert (shotsB_bureau hankoPath): grab at stamp+26, the dab on the pad at stamp+42..47, the press, the lift
    t["grab"], t["pad"] = t["stamp"] + 26, t["stamp"] + 45
    # the pats (shotsB_kit PAT: a tap every 1/2.6 s once the pat pose is in, stop1+2 .. the insert)
    t["pats"] = [int(round(30 * k / 2.6)) for k in range(int(t["stop1"] * 2.6 / 30), int(t["stamp"] * 2.6 / 30) + 1)
                 if t["stop1"] + 6 <= 30 * k / 2.6 < t["stamp"] - 2]
    return t


TT = T()


# ================================================================ beds
def beds():
    t, S = TT, SEG
    hook_end = S["bureau"] + 12
    b3 = BT.span("b3-", (S["bureau"], S["walk"]))
    b4 = BT.span("b4-street", (S["walk"], t["stamp"]))
    ins = BT.span("b4-stamp", (t["stamp"], S["turn"]))
    b5 = BT.span("b5-", (S["turn"], S["bomb"]))
    c7c = BT.span("c7-coast", (t["coast"], t["cabin"]))
    c7i = BT.span("c7-cabin", (t["cabin"], t["ninth"]))
    c8 = BT.span("c8-", (t["ninth"], t["tell"]))
    c910 = (BT.span("c9-", (t["tell"], t["window"]))[0], BT.span("c10-", (t["window"], t["harbour"]))[1])
    c11h = BT.span("c11-harbour", (t["harbour"], t["after"]))
    c11a = BT.span("c11-after", (t["after"], S["rhyme"]))
    e12s = BT.span("e12-stamp", (t["rhyme"], t["coast2"]))
    e12c = BT.span("e12-coast", (t["coast2"], t["name"]))
    e13 = BT.span("e13-", (t["name"], TOTAL))
    f1, f2, kn = t["flash1"], t["flash2"], t["knocked"]
    # the world drops out under each flash (and comes back thin, as dust and wind, after the wave)
    drop1 = kf([(0, 1.0), (f1 - 1, 1.0), (f1 + 6, 0.22), (f1 + 30, 0.08), (TOTAL, 0.08)])
    drop2 = kf([(0, 1.0), (f2 - 1, 1.0), (f2 + 6, 0.25), (f2 + 30, 0.1), (TOTAL, 0.1)])
    hook_air = kf([(0, 0.8), (t["oneMan"], 1.0), (t["oneMan"] + 50, 0.7), (S["bureau"] - 10, 0.45), (hook_end, 0.0)])
    hill = kf([(0, 0.0), (t["oneMan"] - 10, 0.0), (t["oneMan"] + 30, 1.0), (S["bureau"], 0.8), (hook_end, 0.0)])
    after = kf([(0, 0.0), (kn - 12, 0.0), (kn + 6, 1.0), (t["alive"], 0.75), (S["train"] - 4, 0.6), (S["train"] + 4, 0.0)])
    river_back = kf([(0, 0.0), (t["alive"], 0.0), (t["alive"] + 20, 0.6), (S["train"], 0.6)])
    act = kf([(0, 1.0), (t["look"] - 4, 1.0), (t["look"] + 10, 0.0), (TOTAL, 0.0)])
    office_after = kf([(0, 0.0), (c11a[0] - 6, 0.0), (c11a[0] + 4, 1.0), (t["survived"], 0.7), (c11a[1], 0.6)])
    name_air = kf([(0, 1.0), (t["voiceEnd"], 1.0), (TOTAL - 20, 0.55), (TOTAL, 0.4)])
    coast2_rise = kf([(0, 0.0), (e12c[0] - 8, 0.0), (e12c[0] + 20, 0.5), (e12c[1], 1.0), (TOTAL, 1.0)])
    L = [
        # ---- 1-2 the hook: above the clouds, then the hilltop
        Bed("high_air", 0, hook_end, lambda n, r, t0: Y.high_wind(n, r), -24, 0, 12, auto=hook_air,
            desc="high-altitude wind over the cloud sea at dawn (the crane down)"),
        Bed("hill_wind", t["oneMan"] - 12, hook_end, lambda n, r, t0: Y.hill_wind(n, r), -27, 10, 12, auto=hill,
            desc="the hilltop: a breeze in the grass, soft gusts"),
        Bed("shirt_flutter", t["oneMan"] + 6, hook_end, lambda n, r, t0: Y.shirt_flutter(n, r), -31, 14, 12,
            desc="his white shirt fluttering in the wind (flap pulses with the gusts + recorded cloth snaps)"),
        # ---- 3 the Hiroshima drafting bureau (and the b4-stamp insert on a desk there)
        Bed("bureau_room", b3[0] - 6, b3[1] + 8, lambda n, r, t0: Y.room_tone(n, r), -34, 12, 8, room="room", send=0.1, desc="the drafting bureau's room tone"),
        Bed("desk_fan", b3[0] - 6, b3[1] + 8, lambda n, r, t0: Y.desk_fan(n, r), -31, 12, 8, room="room", send=0.15,
            desc="an electric desk fan oscillating (motor hum, the blades' air sweeping left-right, the gear click at each end)"),
        Bed("cicadas_window", b3[0] - 6, b3[1] + 10, lambda n, r, t0: Y.cicadas(n, r, "window"), -28, 12, 10,
            desc="the summer cicadas through the open windows (recorded, muffled)"),
        Bed("insert_room", ins[0] - 6, ins[1] + 6, lambda n, r, t0: Y.addm(Y.room_tone(n, r), Y.desk_fan(n, r) * 0.6), -33, 12, 6, room="room", send=0.1,
            desc="the insert on his desk in the bureau: room tone, the fan"),
        Bed("insert_cicadas", ins[0] - 6, ins[1] + 6, lambda n, r, t0: Y.cicadas(n, r, "window"), -31, 12, 6, desc="cicadas through the window (insert)"),
        # ---- 4 the street (the riverside tram street) and 5 the river path: cicadas, far traffic, water
        Bed("cicadas_street", b4[0] - 8, b5[1] + 2, lambda n, r, t0: Y.cicadas(n, r, "street"), -25, 12, 2,
            auto=kf([(0, 1.0), (ins[0] - 2, 1.0), (ins[0] + 10, 0.0), (ins[1] - 10, 0.0), (ins[1] + 2, 0.9), (TOTAL, 0.9)]) * drop1,
            desc="the summer cicada chorus in the trees along the street (recorded); out for the insert; drops out at the flash"),
        Bed("street_far", b4[0] - 8, b5[1] + 2, lambda n, r, t0: Y.street_1945(n, r), -31, 12, 2,
            auto=kf([(0, 1.0), (ins[0] - 2, 1.0), (ins[0] + 10, 0.0), (ins[1] - 10, 0.0), (ins[1] + 2, 0.7), (TOTAL, 0.7)]) * drop1,
            desc="far traffic rumble, a far bicycle bell now and then, sparrows (no voices)"),
        Bed("river", b4[0] - 8, b5[1] + 2, lambda n, r, t0: Y.river_lap(n, r), -30, 12, 2,
            auto=kf([(0, 0.6), (ins[0] - 2, 0.6), (ins[0] + 10, 0.0), (ins[1] - 10, 0.0), (ins[1] + 2, 1.0), (TOTAL, 1.0)]) * drop1,
            desc="the river lapping on the stone embankment (louder on the river path in shot 5)"),
        # ---- 6 after the wave
        Bed("after_air", t["wave"] - 10, S["train"] + 4, lambda n, r, t0: Y.after_air(n, r), -27, 6, 4, auto=after,
            desc="after the wave: a low far roar rolling, a dusty hiss, grit still ticking down"),
        Bed("river_back", t["alive"] - 4, S["train"] + 4, lambda n, r, t0: Y.river_lap(n, r, 0.8), -32, 4, 4, auto=river_back,
            desc="the river comes back, quiet, as he sits up"),
        # ---- 7 August 7: the coast at dawn, the carriage
        Bed("sea_dawn", c7c[0], c7i[0] + 12, lambda n, r, t0: Y.sea_dawn(n, r), -29, 0, 12, desc="the calm sea along the coast at dawn"),
        Bed("train_far", c7c[0], c7i[0] + 12, lambda n, r, t0: G.train_bed(n, r, 1.0, 1.4), -27, 0, 12, room="valley", send=0.15,
            desc="the steam train running along the coast (chuffs, rail-joint clacks, rumble) under the recorded pass"),
        Bed("carriage", c7i[0] - 6, c7i[1] + 8, lambda n, r, t0: Y.carriage(n, r), -27, 12, 8, room="room", send=0.1,
            desc="inside the wooden carriage: muffled wheels over the joints, the body's rumble, window rattles, creaks"),
        # ---- 8 August 9: the Nagasaki bureau
        Bed("naga_room", c8[0] - 6, c8[1] + 8, lambda n, r, t0: Y.addm(Y.room_tone(n, r), Y.cicadas(n, r, "window") * 0.5), -31, 6, 8, room="room", send=0.1,
            desc="the Nagasaki shipyard bureau: room tone, cicadas through the windows"),
        Bed("naga_work", c8[0] - 6, c8[1] + 4, lambda n, r, t0: Y.office_busy(n, r, curve(act)[ns(max(t0, 0)):ns(max(t0, 0)) + n] if t0 >= 0 else np.ones(n)), -30, 6, 4,
            room="room", send=0.15, desc="the office at work - pencils on paper, a page, a ruler - stopping dead as he walks in (heads come up)"),
        # ---- 9-10 the boss's office
        Bed("boss_room", c910[0] - 6, c910[1] + 4, lambda n, r, t0: Y.addm(Y.room_tone(n, r, 480), Y.cicadas(n, r, "far") * 0.35), -32, 6, 4, auto=drop2,
            room="room", send=0.1, desc="the boss's office: close room tone, faint cicadas outside; drops out at the flash"),
        Bed("wall_clock", c910[0] - 6, c910[1] + 4, lambda n, r, t0: st(G.clock_ticks(n, r, 1.0)), -33, 6, 4, auto=drop2, room="room", send=0.25,
            desc="the wall clock ticking"),
        # ---- 11 the harbour wide, the office after
        Bed("harbour", c11h[0] - 4, c11h[1] + 8, lambda n, r, t0: Y.addm(Y.harbour_water(n, r), G.alpine_wind(n, r, 0.6, 0.0) * 0.6), -30, 8, 10,
            auto=kf([(0, 0.4), (c11h[0] + 30, 0.8), (TOTAL, 0.8)]), room="valley", send=0.1, desc="the harbour from the hills: slow water against the quays, wind"),
        Bed("office_after", c11a[0] - 6, c11a[1] + 6, lambda n, r, t0: Y.addm(lp(Y.after_air(n, r), 2500, 1), Y.room_tone(n, r) * 0.5), -29, 4, 6, auto=office_after,
            room="room", send=0.15, desc="the office after the blast: a far low roar through the empty frames, dust in the air"),
        # ---- 12 the rhyme: the stamp insert again, then the coast train between the clouds
        Bed("rhyme_room", e12s[0] - 8, e12s[1] + 10, lambda n, r, t0: Y.addm(Y.room_tone(n, r), Y.desk_fan(n, r) * 0.5, Y.cicadas(n, r, "window") * 0.4), -33, 10, 12,
            room="room", send=0.1, desc="the stamp close-up again: the bureau's room tone, the fan, faint cicadas"),
        Bed("coast_train", e12c[0] - 8, e13[0] + 12, lambda n, r, t0: Y.addm(Y.sea_dawn(n, r), G.train_bed(n, r, 1.0, 2.0) * 0.8), -29, 12, 14, room="valley", send=0.2,
            desc="the coast train far below at dawn (chuffs, clacks) and the sea"),
        Bed("rise_air", e12c[0] - 8, TOTAL, lambda n, r, t0: Y.high_wind(n, r), -28, 12, 0, auto=np.maximum(coast2_rise, kf([(0, 0.0), (e13[0], 0.0), (e13[0] + 14, 0.9), (TOTAL, 0.9)])) * name_air,
            desc="the crane up into the high air between the two far clouds, held under the name"),
        # ---- 13 the name: back on the hilltop
        Bed("name_hill", e13[0] - 6, TOTAL, lambda n, r, t0: Y.hill_wind(n, r), -30, 14, 0, auto=name_air, desc="the hilltop breeze under the name and the photos"),
    ]
    return L


# ================================================================ events
def tr_cues():
    """soft air on the dissolves (no flashes, no whooshes in the bombs)"""
    t, S = TT, SEG
    C = []
    add = C.append
    add(Cue(S["bureau"] - 6, "dissolve_bureau", "dissolve from his face on the hill into the bureau (soft air)", lambda: G.whoosh(rng(10), 1.0, 300, 1500, 0.5, 1.0, 1.0), -31))
    add(Cue(t["stamp"] - 4, "to_insert", "dissolve to the insert on the desk (soft air)", lambda: G.whoosh(rng(11), 0.7, 400, 1800, 0.5, 1.0, 1.0), -33))
    add(Cue(t["rhyme"] - 4, "to_rhyme", "dissolve to the stamp close-up again (soft air)", lambda: G.whoosh(rng(12), 0.8, 400, 1600, 0.5, 1.0, 1.0), -32))
    add(Cue(t["coast2"] - 4, "to_coast", "dissolve from the stamp to the train on the coast (air opening)", lambda: G.whoosh(rng(13), 1.1, 300, 2000, 0.45, 1.1, 0.8), -30))
    add(Cue(t["coast2"] + 20, "crane_up", "the slow crane up from the train to the two far clouds", g0(lambda: G.turn_air(rng(14), fr(t["name"] - t["coast2"]) - 0.4, 220, 1000)), -31))
    add(Cue(t["name"] - 6, "to_name", "dissolve back above the clouds to his face", lambda: G.whoosh(rng(15), 1.0, 1500, 400, 0.45, 1.1, 1.0), -32))
    return C


def hook_cues():
    t = TT
    C = []
    add = C.append
    add(Cue(t["cloudL"], "cloud_rumble_l", "'two': the far left cloud rises over the horizon - a soft deep distant rumble (no boom)",
            g0(lambda: Y.far_rumble(rng(100), 6.5, 33.0)), -24, p=-0.6, room="sky", send=0.25))
    add(Cue(t["cloudR"], "cloud_rumble_r", "'bombs': ...and the right one - a second deep rumble, further right",
            g0(lambda: Y.far_rumble(rng(101), 6.0, 36.0)), -25, p=0.6, room="sky", send=0.25))
    add(Cue(t["oneMan"] + 14, "shirt_gust", "'one man': a gust catches his shirt on the hilltop (recorded cloth)", g0(lambda: G.addm(G.rcloth(rng(102), 0.8), np.r_[np.zeros(ns(0.2)), G.rcloth(rng(103), 0.6)])),
            -28, p=0.1))
    return C


def b_cues():
    t, S = TT, SEG
    C = []
    add = C.append
    # ---- 3 the bureau
    add(Cue(t["roll0"], "roll_drawing", "'a young ship engineer': he rolls up the big tanker drawing on the board (paper crackle + recorded paper)",
            g0(lambda: Y.paper_roll(rng(200), fr(t["roll1"] - t["roll0"]))), -24, p=0.1, room="room", send=0.15))
    add(Cue(t["roll1"] + 4, "roll_lift", "he lifts the rolled drawing to his chest (paper tap + shirt)", g0(lambda: G.addm(G.rpaper(rng(201), "close", 0.5), G.rcloth(rng(202), 0.5))), -28,
            room="room", send=0.15))
    add(Cue(t["cal"] + 6, "calendar_reach", "a colleague reaches for the tear-off calendar (sleeve)", g0(lambda: G.rcloth(rng(203), 0.5)), -31, p=-0.2))
    add(Cue(t["tear"] - 4, "calendar_tear", "'the last day': the page '5' is torn off the calendar block, flutters down and lands on the floor",
            lambda: Y.paper_tear(rng(204), 0.9), -21, p=-0.15, room="room", send=0.2))
    add(Cue(t["shut"] + 10, "case_shut", "'work trip': the suitcase lid comes down and its two latches click shut (real latches)", g0(lambda: Y.case_shut(rng(205))), -21, p=0.25,
            room="room", send=0.2))
    add(Cue(t["shut"] + 16, "case_shut_2", "the second colleague's case: two latches clicked shut", g0(lambda: G.addm(Y.latch(rng(206)), np.r_[np.zeros(ns(0.22)), Y.latch(rng(207))])), -27,
            p=-0.35, room="room", send=0.2))
    add(Cue(t["shut"] + 22, "case_lift", "the case lifted by its handle (leather creak)", g0(lambda: Y.case_lift(rng(208))), -28, p=0.2, room="room", send=0.15))
    for k, d in enumerate((5, 7, 9)):
        add(Cue(t["bow"] + d, "bow", f"'in Hiroshima': the three men bow to the bureau (shirt {k + 1}/3)", g0(lambda k=k: Y.bow(rng(210 + k))), -29, p=(-0.3, 0.0, 0.3)[k],
                room="room", send=0.1))
    # ---- 4 the street: three men with suitcases, the tram, the pats
    C += steps(t["walk"], t["stamp"], "stone", "leather", -24, 3.0, "street", 0.08, desc="the three walk to the station with their suitcases",
               swish=case_creak, fall=(t["walk"] + 4, t["stop1"], 0.0), per=8.0)
    add(Cue(at("train#1"), "tram_pass", "'to the train station': a tram passes behind them, its bell rings twice (recorded 1940s streetcar)",
            lambda: Y.tram_pass(rng(220)), -19, room="street", send=0.1, cut=t["stamp"] + 6, fout=0.35))
    add(Cue(t["stop0"] + 2, "stop", "'he realized': he slows and stops (a scuff, the case swings)", g0(lambda: G.addm(G.rstep(rng(221), "stone", "leather", 0.6), np.r_[np.zeros(ns(0.12)), case_creak(rng(222))])),
            -26, room="street", send=0.08))
    for k, f in enumerate(TT["pats"]):
        add(Cue(f, "pocket_pat", f"he pats his pockets with the right hand ({k + 1}/{len(TT['pats'])}: {'shirt pocket' if k % 2 == 0 else 'trouser pocket'})",
                g0(lambda k=k: Y.pocket_pats(rng(230 + k), 1)), -25, p=0.15))
    # ---- 4 the insert: the hanko (the key sound)
    add(Cue(t["grab"], "hanko_pick", "the insert: a hand picks the little wooden seal up off the desk", g0(lambda: Y.hanko_pick(rng(240))), -28, room="room", send=0.15))
    add(Cue(t["pad"], "hanko_pad", "the seal dabbed on the red ink pad (a soft damp press)", g0(lambda: Y.hanko_pad(rng(241))), -24, room="room", send=0.15))
    add(Cue(t["press"], "hanko_press", "'instead of a signature': THE STAMP - the seal pressed onto the paper, a short dull thump (recorded soft + wood)",
            g0(lambda: Y.hanko_press(rng(242))), -13, bus="hits", room="room", send=0.2))
    add(Cue(t["press"] + 6, "hanko_lift", "the seal lifted off the red mark (a tiny tacky peel)", g0(lambda: Y.hanko_lift(rng(243))), -30, room="room", send=0.1))
    # ---- 5 he turns back; the flash
    add(Cue(t["turn"] + 3, "wave_on", "'so he turned back': he waves the colleagues on (sleeve)", g0(lambda: G.addm(G.rcloth(rng(250), 0.7), np.r_[np.zeros(ns(0.3)), G.rcloth(rng(251), 0.5)])), -27))
    add(Cue(t["turn"] + 12, "nod", "they nod and walk off with their cases", g0(lambda: G.rcloth(rng(252), 0.5)), -31, p=-0.3))
    add(Cue(t["turn"] + 22, "turn_round", "he turns round (shirt, a scuff on the stones)", g0(lambda: G.addm(G.rcloth(rng(253), 0.6), np.r_[np.zeros(ns(0.25)), G.rstep(rng(254), "stone", "leather", 0.5)])),
            -27, room="street", send=0.08))
    C += steps(t["turn"], t["flash1"] + 12, "stone", "leather", -26, 3.0, "street", 0.08, keys=["yamaHero"], desc="he walks back alone along the river",
               fall=(t["turn"] + 44, t["flash1"] + 8, 0.0), seed=1)
    C += steps(t["turn"], t["bomb"], "stone", "leather", -30, 3.0, "street", 0.08, keys=["yamaCol"], desc="the colleagues walk off toward the station", lo=-16, seed=2)
    f1 = t["flash1"]
    add(Cue(f1 - 2, "flash_swell_1", "'the sky flashed white': NO boom - a low swelling rumble + an airy pressure rise; the world drops out under it",
            g0(lambda: Y.pressure_swell(rng(260), 3.4)), -15, bus="hits", room="sky", send=0.25))
    add(Cue(f1 + 2, "shield_eyes", "he squints and throws his arm up against the light (shirt)", g0(lambda: G.rcloth(rng(261), 0.9)), -25))
    add(Cue(f1 + 7, "stop_dead", "he stops dead (a scuff)", g0(lambda: G.rstep(rng(262), "stone", "leather", 0.5)), -29, room="street", send=0.08))
    # ---- 6 the cloud far away, the wave, knocked down, alive
    add(Cue(t["bomb"] - 8, "far_rumble_1", "'the bomb went off three kilometers away': the cloud rising far across the river - a deep long rumble far away",
            g0(lambda: Y.far_rumble(rng(270), 8.0, 30.0, 4)), -17, bus="hits", room="sky", send=0.3))
    kn = t["knocked"]
    add(Cue(kn - 2, "shock_gust", "the shock wave as a wall of wind: dust, grit, leaves and papers rush along the embankment (recorded gust, peak on the hit)",
            lambda: Y.shock_gust(rng(271)), -12, bus="hits", room="street", send=0.1))
    add(Cue(kn, "case_ripped", "'knocked him down': the suitcase is ripped out of his hand and tumbles away on the stones (recorded wood / leather)",
            g0(lambda: Y.case_ripped(rng(272))), -20, p=0.35, room="street", send=0.1))
    add(Cue(kn + 13, "body_fall", "he is thrown on his back on the stones (recorded body impact, a scuff, the shirt)", lambda: Y.body_fall(rng(273)), -15, bus="hits",
            room="street", send=0.08))
    add(Cue(kn + 8, "grit", "grit and small stones fall back down around him", g0(lambda: Y.grit_patter(rng(274), 2.4)), -27))
    add(Cue(kn + 18, "dust_settle", "the dust settling", g0(lambda: Y.dust_settle(rng(275), 3.2)), -27))
    add(Cue(t["burned"] + 4, "burned_hiss", "'burned the left side': he curls his burned left arm in (shirt, a sharp breath)",
            g0(lambda: G.addm(G.rcloth(rng(276), 0.7), np.r_[np.zeros(ns(0.1)), G.breath(rng(277), "inhale", 0.7)])), -26))
    add(Cue(t["alive"] + 4, "sit_up", "he sits up on the stones (shirt, a hand pushing on grit)", g0(lambda: Y.sit_up(rng(278))), -24, room="street", send=0.08))
    add(Cue(t["alive"] + 10, "breathing", "'but he was alive': heavy breathing", g0(lambda: Y.heavy_breaths(rng(279), 3, 0.95)), -24))
    return C


def c_cues():
    t, S = TT, SEG
    C = []
    add = C.append
    # ---- 7 August 7: the coast train, the carriage
    add(Cue(t["coast"], "train_pass", "'the next day he took the train': the recorded steam train along the coast at dawn - whistle, chuffs, hiss, clacks (ElevenLabs)",
            lambda: G.train_pass(rng(300), False), -17, p=-0.15, room="valley", send=0.3, cut=t["cabin"] + 10, fout=0.4))
    add(Cue(t["cabin"] + 2, "train_inside", "inside the carriage: the same train heard through the walls (the recording low-passed)",
            lambda: G.train_pass(rng(301), True), -24, room="room", send=0.15))
    add(Cue(t["cabin"] + 16, "window_rattle", "the carriage window rattles in its frame as he looks out at the sea", g0(lambda: Y.frames_rattle(rng(302), 0.6)), -31, p=0.4))
    # ---- 8 the Nagasaki bureau
    add(Cue(t["ninth"] + 2, "door_open", "'August ninth': the bureau door opens, he steps in (real latch + hinge)", g0(lambda: G.rdoor_open(rng(310), 0.95)), -22, p=0.4,
            room="room", send=0.25))
    C += steps(t["ninth"], t["tell"], "wood", "leather", -25, 3.0, "room", 0.2, keys=["yamaHero"], desc="he walks in, in bandages, across the boards",
               fall=(t["ninth"] + 2, t["tell"] - 4, 0.0), seed=3)
    for k, d in enumerate((2, 6, 11)):
        add(Cue(t["look"] + d, "chair_turn", f"'covered in bandages': a colleague looks up from his desk (chair creak {k + 1}/3)", g0(lambda k=k: Y.chair_turn(rng(320 + k))),
                -27, p=(-0.5, 0.3, -0.1)[k], room="room", send=0.2))
    add(Cue(t["look"] + 4, "pencil_down", "a pencil set down, the papers stop", g0(lambda: G.real("impactWood_light_004", 1.8) * 0.5), -30, p=-0.4, room="room", send=0.2))
    # ---- 9 the boss's office
    add(Cue(t["one"], "gesture_one", "'one bomb': he raises one hand (shirt)", g0(lambda: G.rcloth(rng(330), 0.7)), -27, p=0.2))
    add(Cue(t["city"] - 4, "gesture_city", "'a whole city': his arms sweep wide (shirt, a bandage rustle)", g0(lambda: G.addm(G.rcloth(rng(331), 0.9), np.r_[np.zeros(ns(0.15)), G.rcloth(rng(332), 0.6)])),
            -25, p=0.2))
    add(Cue(t["boss"] + 4, "boss_chair", "the boss leans back in his chair, doubtful (wood creak)", g0(lambda: Y.chair_turn(rng(333), 1.0)), -27, p=-0.2, room="room", send=0.2))
    add(Cue(t["crazy"] - 10, "wave_off", "'he was crazy': the boss waves it off with a smirk (sleeve swish)", g0(lambda: G.rcloth(rng(334), 0.9, "belt")), -24, p=-0.2))
    # ---- 10 the window flashes white again
    f2 = t["flash2"]
    add(Cue(f2 - 2, "flash_swell_2", "'the window flashed white again': the same low pressure swell + airy rise, no boom; the room drops out under it",
            g0(lambda: Y.pressure_swell(rng(340), 3.0)), -15, bus="hits", room="sky", send=0.25))
    add(Cue(f2 + 3, "swivel", "the boss swivels round to the window (chair)", g0(lambda: Y.chair_turn(rng(341), 1.1)), -25, p=-0.2, room="room", send=0.2))
    add(Cue(f2 + 5, "flinch", "he flinches, arm up (shirt)", g0(lambda: G.rcloth(rng(342), 0.8)), -27, p=0.2))
    add(Cue(f2 + 4, "papers_lift", "the papers on the desk lift and lift off (paper flutter + recorded page flaps)", g0(lambda: Y.papers_lift(rng(343), fr(36))), -22,
            room="room", send=0.2))
    # ---- 11 the harbour wide, the office after
    add(Cue(t["hit"] - 8, "far_rumble_2", "'the second bomb hit Nagasaki': the cloud rising behind the hills - a deep long rumble far away",
            g0(lambda: Y.far_rumble(rng(350), 7.5, 32.0, 3)), -17, bus="hits", room="valley", send=0.3))
    a = t["after"]
    add(Cue(a + 2, "office_burst", "'and again': in the office the last glass falls out of the rattling frames, papers fly and settle (recorded, muffled)",
            lambda: (lambda x: (fades(x[0][:, ns(max(0.0, x[1] - 0.3)):], 0.04, 0.3), 0.3))(Y.office_burst(rng(351))), -16, bus="hits", room="room", send=0.15))
    add(Cue(a + 22, "frames_rattle", "an empty window frame still rattles in the casement", g0(lambda: Y.frames_rattle(rng(352), 0.7)), -28, p=-0.4, room="room", send=0.2))
    add(Cue(a + 10, "office_dust", "dust settling in the light", g0(lambda: Y.dust_settle(rng(353), 2.8)), -28))
    add(Cue(a + 8, "crawl_out", "he crawls out from under the desk (cloth, a knee and a hand on the boards, a board creaks)", g0(lambda: Y.crawl_out(rng(354), 1.6)), -22,
            room="room", send=0.15))
    add(Cue(t["survived"] - 24, "stand_up", "he gets up, a hand on the desk (wood knock, the boards)", g0(lambda: G.addm(G.real("impactWood_light_003", 1.2) * 0.5, np.r_[np.zeros(ns(0.3)), G.rstep(rng(355), "wood", "leather", 0.6)])),
            -26, room="room", send=0.15))
    add(Cue(t["survived"] + 2, "survived_breath", "'he survived': an exhale (alive)", g0(lambda: G.breath(rng(356), "exhale", 0.9)), -27))
    add(Cue(a + 30, "boss_look", "the stunned boss beside him (chair)", g0(lambda: Y.chair_turn(rng(357), 0.8)), -30, p=-0.3, room="room", send=0.2))
    return C


def end_cues():
    t = TT
    C = []
    add = C.append
    # ---- 12 the rhyme: the very same stamp sound (same generator, same seed) as shot 4
    add(Cue(t["press2"], "hanko_press_2", "'one forgotten STAMP': the rhyme - the seal pressed onto the paper, the SAME dull thump as in shot 4",
            g0(lambda: Y.hanko_press(rng(242))), -13, bus="hits", room="room", send=0.2))
    add(Cue(t["press2"] + 6, "hanko_lift_2", "the seal lifted off the red mark", g0(lambda: Y.hanko_lift(rng(243))), -30, room="room", send=0.1))
    add(Cue(t["coast2"] + 8, "train_far_pass", "'and the train home': the recorded steam train far below on the coast (low, far)",
            lambda: (lambda x: (lp(x[0], 2500, 1), x[1]))(G.train_pass(rng(360), False)), -24, room="valley", send=0.35))
    C += reveal_cues()
    return C


def reveal_cues():
    """the name unlock (reveal.tsx REVEAL_TIMES): the channel's decrypt / padlock sound (as in video 02), two words, then
    the life dates and the two photo prints sliding in"""
    t = TT
    C = []
    add = C.append
    R0, L0, LT1, LY0, L1, CL = t["R0"], t["LOCK0"], t["LOCK_T1"], t["LOCK_Y0"], t["LOCK1"], t["CLICK"]
    add(Cue(R0, "decrypt_boot", "'His name was…': the encrypted lines boot up (glitch burst)", g0(lambda: G.glitch_burst(rng(700), 0.3, 0.9, 1900)), -19, bus="hits",
            room="sky", send=0.15))
    for k, f in enumerate((R0 + 21, R0 + 29)):
        add(Cue(f, "decrypt_hiccup", f"decrypt hiccup {k + 1}", g0(lambda k=k: G.glitch_burst(rng(701 + k), 0.1, 0.8, 2400)), -25, bus="hits"))
    add(Cue(R0 + 2, "decrypt_chatter", "scrambled characters cycling: digital chatter thinning out as the letters lock",
            g0(lambda: G.decrypt_chatter(rng(705), fr(L1 - R0 - 2) + 0.03, 34, 10)), -22, bus="hits", room="sky", send=0.1))
    locks = [int(round(L0 + k * (LT1 - L0) / 6)) for k in range(7)] + [int(round(LY0 + k * (L1 - LY0) / 8)) for k in range(9)]
    penta = [440.0, 493.88, 554.37, 659.25, 739.99, 880.0, 987.77, 1108.73, 1318.51, 1479.98, 1760.0, 1975.53, 2217.46, 2637.02, 2959.96, 3520.0]
    for k, f in enumerate(locks):
        add(Cue(f, "letter_lock", f"letter {k + 1}/16 locks in ({'TSUTOMU' if k < 7 else 'YAMAGUCHI'}; tick + ping, rising)",
                g0(lambda k=k: G.letter_lock(rng(710 + k), penta[min(k, 15)])), -27 + 0.25 * k, p=-0.4 + 0.05 * k, bus="hits", room="sky", send=0.15))
    add(Cue(CL, "padlock_click", "the padlock CLICKS open (shackle snap, spring ring)", lambda: G.padlock_click(rng(730)), -12, bus="hits", room="sky", send=0.15))
    add(Cue(CL, "low_hit_name", "...and a soft low hit under TSUTOMU YAMAGUCHI", g0(lambda: G.low_hit(rng(731), 43.65, 0.8, 2.6)), -18, bus="hits", room="sky", send=0.2))
    D0, D1 = t["DATE0"], t["DATE1"]
    add(Cue(D0, "date_chatter", "1916–2010 decrypts under the name (softer chatter)", g0(lambda: G.decrypt_chatter(rng(735), fr(D1 - D0) + 0.05, 26, 12, 2000, 6000)), -28, bus="hits"))
    for i in range(8):
        f = int(math.floor(D0 + 2 + (i * (D1 - D0 - 2)) / 7 + 0.5))
        add(Cue(f, "date_lock", f"date digit {i + 1}/8 locks", g0(lambda i=i: G.tick(rng(740 + i), 2600 + 120 * i, 0.8, 0.025)), -31, bus="hits"))
    cd = t["card_dur"]
    for k, (f, pp) in enumerate(((t["CARD0"], -0.45), (t["CARD1"], 0.45))):
        add(Cue(f, "photo_slide", f"the {('Hiroshima', 'Nagasaki')[k]} cloud photo print slides in from the {('left', 'right')[k]} and settles (swish + a real paper set down)",
                g0(lambda k=k: Y.photo_slide(rng(750 + k), fr(cd))), -21, p=pp, room="sky", send=0.1))
    add(Cue(t["SWEEP0"], "photo_shimmer", "the light sweep across the two prints (very soft glass shimmer)", g0(lambda: G.shimmer(rng(752), 1.0)), -31, room="sky", send=0.3))
    return C


def date_cues():
    """the date label (overlays.tsx): a soft, quiet paper flip each time a date appears"""
    C = []
    for k, (f, y) in enumerate(BT.date_changes()):
        if not y or f < 5:
            continue
        C.append(Cue(f, "date_flip", f"the date '{y}' appears (a soft paper flip)", g0(lambda k=k: lp(G.rpaper(rng(800 + k), "flip", 0.8), 6000, 1)), -30))
    return C


def cues():
    return tr_cues() + hook_cues() + b_cues() + c_cues() + end_cues() + date_cues()


# ================================================================ render
ROOMS = {
    "street": dict(rt60=0.8, seed=41, pre=0.01, hf=1.6, early=[(0.019, 0.4, -0.6), (0.043, 0.3, 0.6), (0.079, 0.2, -0.2)]),
    "room": dict(rt60=0.5, seed=44, pre=0.004, hf=1.6, early=[(0.007, 0.4, -0.5), (0.013, 0.3, 0.5)]),
    "valley": dict(rt60=2.8, seed=46, pre=0.05, hf=1.6, early=[(0.21, 0.35, -0.6), (0.43, 0.25, 0.6)]),
    "sky": dict(rt60=2.6, seed=48, pre=0.03, hf=1.0, early=[(0.05, 0.3, -0.5), (0.09, 0.25, 0.5)]),
}
BED_OFFSET, EVENT_OFFSET = 10.0, 7.0     # dB on every bed / event level above (the whole design sits this much closer to the voice)
TRIM_REQ = {"main": 2.0, "hits": 3.0}   # min LU the voice stays above each event (speech band, pre-duck) on spoken words
SPEECH_BAND = (250.0, 5000.0)
TRIM_MAX = 12.0
BUS_CEIL = {"main": 10 ** (-9 / 20), "hits": 10 ** (-4 / 20)}
PEAK_CAP = {"main": 10 ** (-12 / 20), "hits": 10 ** (-9 / 20)}
END_FADE = 1.6                          # s: the soft fade into the last frame


def source_hash():
    h = hashlib.sha1()
    for f in ("sfx_yama.py", "sfx_yama_gen.py", "sfx_mona_gen.py", "sfx_onoda_gen.py", "dsp.py", "beats_yama.py"):
        h.update(open(os.path.join(HERE, f), "rb").read())
    h.update(open(beats_yama.CACHE, "rb").read())
    for d in (G.ELEVEN,):
        for fn in sorted(os.listdir(d)):
            h.update(f"{fn}{os.path.getsize(os.path.join(d, fn))}".encode())
    return h.hexdigest()[:12]


def soft_clip(x, c, knee=0.6):
    k = knee * c
    a = np.abs(x)
    over = a > k
    y = x.copy()
    y[over] = np.sign(x[over]) * (k + (c - k) * np.tanh((a[over] - k) / (c - k)))
    return y


def bed_gate(a, b, xa, xb):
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
            k = ns(c.cut / FPS - t0)
            if 0 < k < x.shape[1]:
                x = fades(x[:, :k], 0.0, c.fout)
        if c.lpf:
            x = lp(x, c.lpf, 1)
        cur = momentary_max(x)
        if np.isfinite(cur):
            x = x * dbg(v_ref + c.lvl + EVENT_OFFSET - cur)
        pk = np.abs(x).max()
        cap = PEAK_CAP[c.bus] if c.cap is None else 10 ** (c.cap / 20)
        if pk > cap:                                            # clicks / ticks have a huge crest factor: keep them off the limiter
            c.trim = 20 * np.log10(cap / pk)
            x = x * (cap / pk)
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
    log(f"events done ({len(C)}, {sum(1 for c in C if c.trim < 0)} auto-trimmed); real recordings used: {len(G.REAL_USED)}"
        + (f", MISSING (synth fallback): {sorted(G.REAL_MISSING)}" if G.REAL_MISSING else ""))
    BL.append(Cue(0, "real_recordings", ", ".join(sorted(G.REAL_USED)) or "(none: synth fallbacks)", None, 0.0, kind="real"))
    for k, s in sends.items():
        if np.abs(s).max() > 0:
            bus["main"] += 0.6 * convolve_st(s, make_ir(**ROOMS[k]))
    tail = np.ones(N)
    k0 = N - ns(END_FADE)
    tail[k0:] = (0.5 + 0.5 * np.cos(np.pi * np.arange(N - k0) / (N - k0))) ** 1.5
    for k in bus:
        bus[k] = soft_clip(hp(bus[k], 25, 2), BUS_CEIL[k]) * tail[None, :]
        bus[k] = fades(bus[k], 0.002, 0.003)
    return bus, BL + C


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:  # noqa
        pass
    import mix_yama
    from dsp import write_wav
    v = st(mix_yama.voice_for_mix())
    buses, C = render(integrated(v), print)
    os.makedirs(AUD, exist_ok=True)
    write_wav(os.path.join(AUD, "sfx.wav"), buses["main"] + buses["hits"])
    for c in sorted(C, key=lambda c: c.t):
        print(f"{c.t:7.3f}  {c.frame:5d}  {c.name:<16} {c.lvl:+4.0f} {c.trim:+5.1f}  {c.desc}")
    print(f"wrote {os.path.join(AUD, 'sfx.wav')} (dry, before ducking; run mix_yama.py for the mix)")


if __name__ == "__main__":
    main()
