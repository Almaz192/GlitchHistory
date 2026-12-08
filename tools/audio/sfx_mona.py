# Video 02 "Mona Lisa" SFX, v2 (2026-11-30: the re-cut ~64 s voice; owner on v1: "the knock on his door - some strange
# sounds, definitely not knocking. Take the sound effects seriously."): every sound effect + ambience bed as a cue list
# timed to the edit. KEY ACTIONS ARE REAL RECORDINGS (Kenney CC0 packs in assets/sfx/kenney, see sfx_mona_gen.py r*):
# the knocks (three firm knuckle knocks on a wooden door + the door rattling in its frame), footsteps, doors / handles /
# locks / keys, cloth, paper and newspapers, the frame lifting off its hooks, the trunk lid and false bottom, the cell
# door, the camera flash pops (+ a synthesized magnesium whoosh), the glass shatter. Beds, air, whooshes and the alarm
# stay synthesized (sfx_mona_gen.py + the video-01 kit).
# Timing: beats_mona.py. Every cue is anchored to a word of the voice (engine/words.ts grammar) and takes the shot
# files' own beat when the edit exports it (BT.beat("ba_lid", "hidden#2+3")), so it works while the shots are being
# rebuilt (core dump) and locks to the final animation once they build (full dump: beat tables, camera, walkers).
# Rendered into two stereo buses (main + hits; hits are ducked less under the voice). Engine copied from sfx_onoda.py.
# Levels: an EVENT's level is its max momentary loudness in LU vs the voice's integrated loudness; a BED's level is its
# integrated loudness vs the voice (before its automation curve). Every event is auto-trimmed so the voice stays on top.
#   python tools/audio/sfx_mona.py   -> videos/02-monalisa/audio/sfx.wav (dry, before ducking) + cue printout
import hashlib
import math
import os
import sys
import zlib
import numpy as np
from dsp import SR, ns, rng, dbg, lp, hp, bp, pan, st, place, fades, make_ir, convolve_st, momentary, momentary_max, integrated
import sfx_mona_gen as G
import beats_mona

BT = beats_mona.Beats()
B = BT.B
FPS = beats_mona.FPS
DUR = BT.DUR
N = ns(DUR)
HERE = os.path.dirname(os.path.abspath(__file__))
AUD = beats_mona.AUD
TOTAL = BT.TOTAL
SEG = BT.SEG
at, beat = BT.at, BT.beat


def fr(f):
    return f / FPS


class Cue:
    def __init__(self, frame, name, desc, gen, lvl, p=0.0, room=None, send=0.0, bus="main", cut=None, lpf=None, dt=0.0, kind="event", fx=None, cap=None):
        self.frame, self.t = int(frame), frame / FPS + dt
        self.cap = cap                                     # dBFS sample-peak cap before the master gain (None = the bus default)
        self.name, self.desc, self.gen, self.lvl = name, desc, gen, lvl
        self.p, self.room, self.send, self.bus, self.cut, self.lpf, self.kind, self.fx = p, room, send, bus, cut, lpf, kind, fx
        self.trim, self.measured = 0.0, None


class Bed:
    """(name, frames [a, b), gen(n, r, t0) -> stereo, level LU vs voice (integrated, before `auto`), fade-in / -out frames,
    auto = per-frame linear gain over the whole video (or None), room send)"""

    def __init__(self, name, a, b, gen, lvl, fin=8, fout=8, auto=None, room=None, send=0.0, desc=""):
        self.name, self.a, self.b, self.gen, self.lvl, self.fin, self.fout, self.auto = name, int(a), int(b), gen, lvl, fin, fout, auto
        self.room, self.send, self.desc = room, send, desc


def g0(fn):
    return lambda: (fn(), 0.0)


def pos_of(f, p):
    return BT.rel(f, p)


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
    """heel strikes of every walker of every shot overlapping [f0, f1) (full dump), restricted to the range"""
    out = []
    for sid, a, b, _x in BT.shots:
        if b <= f0 or a >= f1:
            continue
        for x in BT.footfalls(sid, None, 0.35, max(a, f0), min(b, f1)):
            if keys is None or any(x[4].startswith(k) for k in keys):
                out.append(x)
    return sorted(out, key=lambda x: x[0])


def steps(f0, f1, surface, shoe, lvl, ref=2.5, room=None, send=0.0, keys=None, swish=None, desc="", per=16.0, fall=None, lo=-14.0, seed=0, lpf=None):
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
            d, pp, front = pos_of(f, p3 + [0, 0.1, 0])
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
        C.append(Cue(f, "step", f"{desc}: step {k + 1}/{len(ff)} ({surface}, {src}, {d:.1f} m)", gen, lvl + g, p=pp * 0.85, room=room, send=send,
                     dt=(fx - f) / FPS, lpf=lpf))
    return C


# ================================================================ the timeline of v2 (word anchors, beats when exported)
def T():
    """every frame the cues use, in one place (beat name if the edit exports it, else the word anchor)"""
    t = dict(
        # 1 hook
        doors=beat("h_doors", 6), out=beat("h_out", "man#1+4"), glanceL=beat("h_glanceL", "walked#1+2"), glanceR=beat("h_glanceR", "louvre#1+2"),
        mona=beat("h_mona", "mona#1"), peek=beat("h_peek", "hidden#1"), stop=beat("h_stop", "and#1+4"), back=beat("h_back", "could"),
        push=beat("h_push", "the#3-6"), shut=beat("h_shut", "mona#2+2"),
        # 2 theft: the salon, the locked door
        lift0=beat("lift_start", SEG["theft"]), lift=beat("lift_glance", "white-4"), up=beat("lift_up", "lifted+6"), off=beat("lift_off", "off-6"),
        look=beat("lift_look", "wall#1-2"),
        grab=beat("s3_grab", "door#1-2"), locked=beat("s3_locked", "locked-6"), panic=beat("s3_panic", "locked+8"), worker=beat("s3_worker", "so#1-2"),
        opened=beat("s3_swing", "opened-4"), nod=beat("s3_nod", "it#2+2"), relief=beat("s3_relief", "for#1"), go=beat("s3_go", "him#1"),
        # 3 chase
        day=beat("s4_day", "noticed+6"), painter=beat("s4_painter", "until-4"), found=beat("s4_found", "found"), hooks=beat("s4_hooks", "hooks"),
        poet=beat("s5_poet", "poet-8"), young=beat("s5_young", "and#2+2"), card=beat("s5_card", "pablo-8"), cardOut=beat("s5_cardOut", "and#3-10"),
        seasons=beat("s6_start", "and#3-1"), winter=beat("s6_winter", "years#1+6"), rise=beat("s6_rise", "years#1+12"),
        # 4 trunk
        window=beat("ba_inside", "tiny-10"), lid=beat("ba_lid", "hidden#2+3"), board=beat("ba_board", "with#2+2"),
        # 5 florence
        train=beat("bt_train", SEG["trap"]), florence=beat("bt_florence", "florence-4"), dealer=beat("bt_exam", "but#2+6"), director=beat("bt_look", "director+4"),
        later=beat("bt_later", "and#4"), feet=beat("bt_feet", "police#2-12"), knock=beat("bt_knock", "knocked"), jolt=beat("bt_jolt", "knocked+6"),
        flood=beat("bt_door", "knocked+20"),
        # 6 prison
        open=beat("br_open", "thief+2"), squint=beat("br_squint", "served+4"), stand=beat("br_stand", "only+2"), walk=beat("br_walk", "seven#1+6"),
        # 7 twist (shotsC_beats BC)
        before=beat("bc_before", "before"), visitors=beat("bc_visitors", "visitors"), walked=beat("bc_walked", "walked#2"), past=beat("bc_past", "past"),
        but=beat("bc_but", "but#3"), newspapers=beat("bc_newspapers", "newspapers"), all=beat("bc_all", "all#2"), world=beat("bc_world", "world"),
        came=beat("bc_came", "came"), most=beat("bc_most", "most#2"), famous=beat("bc_famous", "famous#2"), painting=beat("bc_painting", "painting#3"),
        earth=beat("bc_earth", "earth"), so=beat("bc_so", "so#2"), beginning=beat("bc_beginning", "beginning"),
        man=beat("bc_man", "man#3"), madeFamous=beat("bc_madeFamous", "famous#3"), his=beat("bc_his", "his#3"), peruggia=beat("bc_peruggia", "peruggia"),
        peruggiaEnd=beat("bc_peruggiaEnd", "peruggia>"), like=beat("bc_like", "like#1"), subscribeEnd=beat("bc_subscribeEnd", "subscribe>"),
        wait=beat("bc_wait", "wait"), in2025=beat("bc_in2025", "in#8"), louvre=beat("bc_louvre", "louvre#2"), robbed=beat("bc_robbed", "robbed"),
        voiceEnd=B["voice_end"],
    )
    t["impact"] = B.get("impact", t["robbed"] + 3)
    t["back_end"] = B.get("sc_back1", t["so"] - 2)
    t["news0"], t["news1"] = B.get("sc_news0", t["but"] - 2), B.get("sc_news1", t["came"] - 6)
    t["era0"], t["era1"] = t["so"] + 4, t["beginning"] + 10
    R0 = B.get("rv_R0", t["his"])
    t.update(R0=R0, LOCK0=B.get("rv_LOCK0", R0 + 12), LOCK1=B.get("rv_LOCK1", t["peruggia"] - 1), CLICK=B.get("rv_CLICK", t["peruggia"] + 2))
    t.update(DATE0=B.get("rv_DATE0", t["CLICK"] + 5), DATE1=B.get("rv_DATE1", t["CLICK"] + 16), CARD0=B.get("rv_CARD0", t["peruggiaEnd"] + 1))
    t.update(CARD1=B.get("rv_CARD1", t["CARD0"] + 28), ALARM0=B.get("rv_ALARM0", t["subscribeEnd"] + 1))
    t["key"] = t["opened"] - 8                         # the key turns just before the door swings
    t["knocks"] = [t["knock"], t["knock"] + 5, t["knock"] + 10]   # shotsB_trip KNOCKS (the door shudders on each)
    return t


TT = T()


# ================================================================ the train shots (exterior / compartment interior)
def train_spans():
    """[from, to) of the exterior train shot(s) and of a compartment interior if part B has one (a b-train* shot whose
    id says comp / int / cabin / inside); without a shot table: the exterior from SEG.trap to the Florence dissolve"""
    ext, inn = [], []
    for sid, a, b, _x in BT.shots:
        if sid.startswith("b-train") or "compart" in sid:
            (inn if any(k in sid for k in ("comp", "int", "cabin", "inside")) else ext).append((a, b))
    e = (min(a for a, b in ext), max(b for a, b in ext)) if ext else (SEG["trap"], TT["florence"])
    i = (min(a for a, b in inn), max(b for a, b in inn)) if inn else None
    return e, i


# ================================================================ beds
def beds():
    t, S = TT, SEG
    pr = S.get("prison", t["open"] - 10)
    train_ext, train_int = train_spans()
    hook_auto = kf([(0, 0.55), (t["doors"] + 14, 0.8), (t["out"], 1.0), (t["push"], 0.9), (S["theft"] + 4, 0.35), (S["theft"] + 14, 0.0)])
    stair0 = t["grab"] - 14
    stair_street = kf([(0, 0.0), (t["opened"] - 2, 0.0), (t["opened"] + 12, 1.0), (S["chase"], 1.3), (S["chase"] + 12, 0.0)])
    lapse = kf([(S["chase"], 0.7), (t["day"], 1.0), (t["painter"] - 6, 0.5), (t["painter"] + 6, 0.0)])
    morning = kf([(0, 0.0), (t["painter"] - 8, 0.0), (t["painter"] + 6, 1.0), (t["poet"] - 8, 0.8), (t["poet"], 0.0)])
    police = kf([(0, 0.0), (t["poet"] - 12, 0.0), (t["poet"] - 2, 1.0), (t["seasons"] - 4, 1.0), (t["seasons"] + 6, 0.0)])
    W = t["winter"]
    summer = kf([(0, 0.0), (t["seasons"] - 8, 0.0), (t["seasons"], 1.0), (t["seasons"] + 10, 0.6), (W - 2, 0.35), (W + 10, 0.5), (t["rise"] + 10, 0.7), (S["trunk"] + 12, 0.0)])
    autumn = kf([(0, 0.0), (t["seasons"] + 2, 0.0), (t["seasons"] + 8, 1.0), (W - 4, 0.8), (W + 4, 0.0)])
    winter = kf([(0, 0.0), (W - 8, 0.0), (W, 1.0), (W + 8, 0.9), (W + 16, 0.0)])
    spring = kf([(0, 0.0), (W + 6, 0.0), (W + 14, 1.0), (t["rise"] + 14, 0.6), (S["trunk"], 0.2), (S["trunk"] + 10, 0.0)])
    roofs = kf([(0, 0.0), (S["trunk"] - 6, 0.0), (S["trunk"] + 8, 1.0), (t["window"] - 6, 1.0), (t["window"] + 8, 0.25), (S["trap"], 0.15)])
    attic = kf([(0, 0.0), (t["window"] - 10, 0.0), (t["window"] + 6, 1.0), (S["trap"] - 6, 1.0), (S["trap"] + 4, 0.0)])
    flo_day = kf([(0, 0.0), (t["florence"] - 10, 0.0), (t["florence"] + 4, 1.0), (t["dealer"], 0.75), (t["later"], 0.6), (t["later"] + 14, 0.0)])
    eve = kf([(0, 0.0), (t["later"] - 4, 0.0), (t["later"] + 10, 1.0), (t["flood"], 1.0), (t["flood"] + 6, 0.5), (pr, 0.4), (pr + 6, 0.0)])
    outside = kf([(0, 0.0), (t["open"], 0.0), (t["open"] + 20, 0.8), (S["twist"], 1.2), (S["twist"] + 15, 0.0)])
    cell = kf([(0, 1.0), (t["open"] + 10, 1.0), (S["twist"], 0.5), (S["twist"] + 15, 0.0)])
    s1910 = kf([(0, 0.0), (S["twist"], 0.0), (S["twist"] + 15, 1.0), (t["news0"] - 10, 1.0), (t["news0"] + 10, 0.0)])
    era = BT.era
    c1914 = kf([(0, 0.0), (t["news1"] - 6, 0.0), (t["news1"] + 8, 1.0), (t["came"] + 4, 1.0), (t["came"] + 14, 1.35), (t["so"], 1.1), (TOTAL, 1.0)]) * np.sqrt(np.clip(1 - era, 0, 1))
    today = np.sqrt(np.clip(era, 0, 1)) * kf([(0, 1.0), (t["man"] - 4, 0.8), (t["madeFamous"] + 6, 0.45), (t["R0"], 0.35), (t["CARD1"], 0.35), (t["like"], 0.45),
                                             (t["ALARM0"], 0.45), (t["ALARM0"] + 6, 0.9), (S["cliff"], 1.0)])
    panic = kf([(0, 0.0), (t["ALARM0"], 0.0), (t["ALARM0"] + 4, 1.0), (S["cliff"], 1.0)])
    alarm = kf([(0, 0.0), (t["ALARM0"] - 1, 0.0), (t["ALARM0"] + 1, 1.0), (S["cliff"], 1.0), (S["cliff"] + 4, 0.85), (t["wait"], 0.75), (t["impact"], 0.75),
                (t["impact"] + 4, 1.0), (t["voiceEnd"] + 3, 1.0), (t["voiceEnd"] + 5, 0.0)])
    L = [
        # ---- 1 hook: a sunny 1911 morning outside the Louvre's side door
        Bed("street_1911", 0, S["theft"] + 14, lambda n, r, t0: G.street_1911(n, r, 1.0, 1.0), -24, 0, 10, auto=hook_auto, room="street", send=0.12,
            desc="Paris street 1911 morning: far horses + carriages on the cobbles (each passing pans), harness bells, low murmur, sparrows"),
        Bed("street_air", 0, S["theft"] + 14, lambda n, r, t0: G.alpine_wind(n, r, 0.35, 0.0), -38, 0, 10, auto=hook_auto, desc="soft morning air between the façades"),
        # ---- 2 theft: the salon, the back stairs
        Bed("hall_salon", S["theft"] - 6, stair0 + 10, lambda n, r, t0: G.addm(G.lp(G.stereo_noise(n, r, 1.5, 0.5), 700, 2) * 0.4, G.pan(G.hall_steps(n, r, 1, "parquet") * 0.25, -0.4)),
            -30, 12, 12, room="hall", send=0.6, desc="the Salon Carré: big still air, a far worker's steps echoing somewhere in the galleries"),
        Bed("stairwell", stair0, S["chase"] + 6, lambda n, r, t0: G.lp(G.stereo_noise(n, r, 1.4, 0.4), 900, 2) * 0.5, -31, 12, 10, room="stairs", send=0.3,
            desc="the back-stairs landing: close stone air"),
        Bed("street_bleed", t["opened"] - 4, S["chase"] + 12, lambda n, r, t0: G.street_1911(n, r, 0.8, 1.0, 1.3), -27, 2, 10, auto=stair_street, room="stairs", send=0.15,
            desc="the street outside pours in as the door swings open (horses, sparrows), into the street light"),
        # ---- 3 chase
        Bed("hall_day", S["chase"], t["painter"] + 6, lambda n, r, t0: G.addm(G.walla(n, r, "far"), G.pan(G.hall_steps(n, r, 4, "parquet"), 0.0) * 0.5),
            -26, 10, 8, auto=lapse, room="hall", send=0.45, desc="'nobody noticed for a whole day': the recorded museum crowd (far, darker) + footsteps passing the empty spot"),
        Bed("hall_morning", t["painter"] - 8, t["poet"], lambda n, r, t0: G.lp(G.stereo_noise(n, r, 1.5, 0.5), 650, 2) * 0.4, -31, 0, 4, auto=morning, room="hall", send=0.5,
            desc="next morning: the quiet hall around the painter"),
        Bed("police_room", t["poet"] - 12, t["seasons"] + 6, lambda n, r, t0: G.addm(G.lp(G.stereo_noise(n, r, 1.5, 0.5), 500, 2) * 0.5, G.st(G.clock_ticks(n, r, 1.0)) * 0.35,
                                                                                  G.lp(G.street_1911(n, r, 0.4, 0.0, 2.5), 900, 2) * 0.4),
            -30, 6, 6, auto=police, room="room", send=0.25, desc="the police room: close room tone, a wall clock ticking, the city beyond the window"),
        Bed("street_summer", t["seasons"] - 8, S["trunk"] + 12, lambda n, r, t0: G.street_1911(n, r, 0.7, 1.2), -25, 3, 6, auto=summer, room="street", send=0.12,
            desc="the street by the WANTED column (horses, sparrows, murmur); quieter at dusk as the camera rises to the roofs"),
        Bed("autumn_wind", t["seasons"] - 4, W + 10, lambda n, r, t0: G.addm(G.alpine_wind(n, r, 1.0, 0.0), G.st(G.leaves(n, r, 260, 900, 6000, 0.6)) * 0.4), -27, 2, 4, auto=autumn,
            desc="the seasons race: autumn gusts + leaves skittering down the street"),
        Bed("winter_hush", W - 10, W + 20, lambda n, r, t0: G.lp(G.alpine_wind(n, r, 0.8, 0.4), 1500, 2), -29, 2, 4, auto=winter, desc="1912 snow: a muffled winter wind"),
        Bed("spring_birds", W, S["trunk"] + 12, lambda n, r, t0: G.sparrows(n, r, 3.0), -30, 2, 6, auto=spring, desc="spring: the sparrows return"),
        # ---- 4 trunk: over the dusk roofs, through the window, the attic
        Bed("roofs_dusk", S["trunk"] - 8, S["trap"], lambda n, r, t0: G.addm(G.alpine_wind(n, r, 0.6, 0.15), G.pigeons(n, r, 0.4, 0.08) * 0.7,
                                                                             G.lp(G.street_1911(n, r, 0.4, 0.3, 2.6), 1200, 2) * 0.7),
            -26, 12, 4, auto=roofs, desc="over the Paris roofs at dusk: wind, pigeons on the tiles, the city below"),
        Bed("attic", t["window"] - 12, S["trap"] + 4, lambda n, r, t0: G.addm(G.pan(G.roof_creaks(n, r, 0.35), 0.3) * 0.6, G.lp(G.pigeons(n, r, 0.3, 0.03), 1800, 2) * 0.5,
                                                                              G.st(G.candle_bed(n, r)) * 0.5),
            -29, 6, 6, auto=attic, room="room", send=0.15, desc="inside the tiny attic room: old timbers creaking, pigeons muffled through the roof, the candle"),
        # ---- 5 florence: the train, Florence through the window, the evening knock
        Bed("alps_train", S["trap"] - 4, train_ext[1] + 6, lambda n, r, t0: G.addm(G.alpine_wind(n, r, 0.7, 0.3), G.train_bed(n, r, 1.0, 1.1) * 0.7), -26, 10, 8,
            room="valley", send=0.25, desc="1913, outside: the Alpine wind + a synthesized chuff / clack rumble under the recorded train pass"),
        *([Bed("compartment", train_int[0] - 6, train_int[1] + 6, lambda n, r, t0: G.lp(G.train_bed(n, r, 1.0, 1.0), 700, 2) * 1.2, -26, 8, 10, room="room", send=0.15,
               desc="inside the compartment: the wheels' clickety-clack and the rumble through the walls (muffled)")] if train_int else []),
        Bed("florence", t["florence"] - 10, t["later"] + 14, lambda n, r, t0: G.florence_street(n, r, 1.0, [(fr(t["florence"] + 4) - t0, 196.0), (fr(t["florence"] + 52) - t0, 196.0)]),
            -26, 10, 14, auto=flo_day, room="room", send=0.08, desc="Florence through the open hotel window: swifts racing past, the street below, the dome's bells"),
        Bed("hotel_room", t["florence"] - 10, pr + 6, lambda n, r, t0: G.lp(G.stereo_noise(n, r, 1.5, 0.5), 550, 2) * 0.4, -34, 10, 6, room="room", send=0.2,
            desc="the hotel room's own air"),
        Bed("florence_eve", t["later"] - 4, pr + 6, lambda n, r, t0: G.addm(G.florence_street(n, r, 0.6, [(fr(t["later"] + 6) - t0, 165.0)], 2.4), G.sparrows(n, r, 0.4, 2.0) * 0.3),
            -31, 14, 6, auto=eve, desc="evening: the street quieter, one far bell, the last swifts"),
        # ---- 6 prison
        Bed("prison", pr - 4, S["twist"] + 15, lambda n, r, t0: G.prison_bed(n, r), -29, 6, 6, auto=cell, room="prison", send=0.45,
            desc="the prison cell: stone air, far drips, a far metal clank echoing"),
        Bed("prison_out", pr, S["twist"] + 15, lambda n, r, t0: G.addm(G.sparrows(n, r, 2.0), G.alpine_wind(n, r, 0.4, 0.0)), -29, 4, 2, auto=outside,
            desc="the warm light outside the open cell door: open air, birds - dissolving into the salon"),
        # ---- 7 twist
        Bed("salon_1910", S["twist"] - 4, t["news0"] + 10, lambda n, r, t0: G.addm(G.walla(n, r, "salon1910"), G.pan(G.hall_steps(n, r, 4, "parquet"), 0.0) * 0.45), -26, 12, 10,
            auto=s1910, room="hall", send=0.45, desc="the salon in 1910: the recorded museum crowd (unhurried, warm) + footsteps echoing in the big hall"),
        Bed("roofs_wind", t["news0"] - 10, t["news1"] + 10, lambda n, r, t0: G.addm(G.alpine_wind(n, r, 0.9, 0.2), G.lp(G.street_1911(n, r, 0.6, 0.6, 2.2), 1800, 1) * 0.7),
            -26, 12, 12, desc="high over the Paris roofs: wind, the city far below"),
        Bed("crowd_1914", t["news1"] - 6, t["era1"] + 30, lambda n, r, t0: G.walla(n, r, "1914"), -24, 8, 30, auto=c1914, room="hall", send=0.35,
            desc="1914, it is back: the recorded crowd, three layers, a touch faster and brighter (crossfades into today with the era morph)"),
        # ---- 8 name: today's crowd; the alarm
        Bed("crowd_today", t["era0"], S["cliff"], lambda n, r, t0: G.addm(G.walla(n, r, "today"), G.pan(G.hall_steps(n, r, 4, "marble", "sneaker"), 0.0) * 0.35),
            -25, 20, 2, auto=today, room="gallery", send=0.3, desc="today's tourists behind the barrier: the recorded crowd, denser and wider (+ sneakers); steps back for the reflection and the name"),
        Bed("crowd_alarm", t["ALARM0"], S["cliff"], lambda n, r, t0: G.walla(n, r, "panic"), -27, 1, 2, auto=panic, room="gallery", send=0.3,
            desc="the alarm: the recorded crowd's murmur jumps up (faster, brighter)"),
        # ---- 8b 2025
        Bed("night_gallery", S["cliff"] - 2, TOTAL, lambda n, r, t0: G.night_hum(n, r), -31, 3, 0,
            auto=kf([(0, 1.0), (t["voiceEnd"] + 4, 1.0), (TOTAL - 10, 0.0), (TOTAL, 0.0)]), room="gallery", send=0.2, desc="the night gallery: ventilation air, the case lights' mains hum"),
        Bed("alarm_bell", t["ALARM0"] - 1, t["voiceEnd"] + 8, lambda n, r, t0: G.addm(G.st(G.alarm_bell(n, r)) * 0.8, G.st(G.siren(n, r)) * 0.6), -25, 0, 2, auto=alarm,
            room="gallery", send=0.4, desc="the museum alarm: electric bell + two-tone siren from the pause after 'subscribe' under 'Wait… in 2025', cut at the black"),
    ]
    return L


# ================================================================ events
def tr_cues():
    """transitions v2: slow dissolves and pushes, no flashes - soft air, one bright swell (prison door -> salon)"""
    t, S = TT, SEG
    C = []
    add = C.append
    add(Cue(t["shut"] + 6, "dissolve_face", "slow push into her face, dissolve to the salon (soft air)", lambda: G.whoosh(rng(10), 1.2, 250, 1400, 0.6, 1.0, 1.0), -24))
    add(Cue(t["grab"] - 10, "dissolve_stairs", "dissolve to the back-stairs landing", lambda: G.whoosh(rng(11), 0.9, 300, 1600, 0.5, 1.0, 1.0), -28))
    add(Cue(S["chase"], "into_street", "he steps out into the street light (a soft airy swell)", lambda: G.into_light(rng(12), 0.7, 0.8), -24))
    add(Cue(t["rise"] + 2, "crane_up", "the slow crane up from the WANTED column to the dusk roofs", g0(lambda: G.turn_air(rng(13), fr(S["trunk"] - t["rise"]) + 0.3, 220, 1000)), -29))
    add(Cue(t["window"], "through_glass", "gliding through the lit attic window (glass shimmer, the outside falls away)",
            g0(lambda: G.addm(G.shimmer(rng(14), 1.0, 2093.0), G.whoosh(rng(15), 1.0, 1500, 500, 0.4, 1.0, 1.0)[0] * 0.7)), -25, room="room", send=0.2))
    add(Cue(t["florence"] + 2, "to_florence", "dissolve to the Florence dome through the hotel window", lambda: G.whoosh(rng(16), 1.0, 400, 2000, 0.4, 1.1, 0.8), -28))
    add(Cue(t["later"] + 2, "hours_later", "hours later (dissolve to the evening)", lambda: G.whoosh(rng(17), 0.9, 1500, 400, 0.45, 1.1, 1.0), -29))
    add(Cue(S["twist"], "light_dissolve", "the prison door's warm light dissolves into the salon's skylight (a soft bright swell, not a flash)",
            lambda: G.into_light(rng(18), fr(S["twist"] - t["walk"]) + 0.3, 0.7), -23))
    add(Cue(t["news0"], "to_roofs", "dissolve up to the sky over the Paris roofs", lambda: G.whoosh(rng(19), 1.0, 500, 2600, 0.45, 1.1, 0.8), -27))
    add(Cue(t["man"] - 6, "push_glass", "the slow push to the glass case", g0(lambda: G.turn_air(rng(20), fr(t["his"] - t["man"]) + 0.4, 220, 900)), -31))
    add(Cue(S["cliff"], "red_cut", "the frame goes red: cut to the 2025 night gallery", lambda: G.whoosh(rng(21), 0.6, 2500, 300, 0.25, 1.0, 1.2), -22, bus="hits"))
    add(Cue(t["voiceEnd"] + 4, "black_hit", "cut to black: a low hit as the alarm stops", g0(lambda: G.low_hit(rng(22), 41.2, 1.0, 1.4)), -10, bus="hits", room="gallery", send=0.25))
    return C


def a_cues():
    t, S = TT, SEG
    C = []
    add = C.append
    # ---- 1 hook (v1, liked)
    add(Cue(t["doors"], "doors_open", "the Louvre's tall side doors swing open (real door, slowed: heavy latch + hinges)", g0(lambda: G.rdoor_open(rng(100), 0.72)), -20, room="street", send=0.2))
    C += steps(0, S["theft"], "cobble", "leather", -20, 2.5, "street", 0.1, desc="he walks out toward us, the painting under his coat", fall=(t["out"] - 18, t["stop"], 0.0), per=15)
    add(Cue(t["glanceL"], "glance_l", "a nervous glance left (coat)", g0(lambda: G.rcloth(rng(101), 0.8)), -29, p=-0.2))
    add(Cue(t["glanceR"], "glance_r", "...and right", g0(lambda: G.rcloth(rng(102), 0.8)), -29, p=0.2))
    add(Cue(t["peek"], "coat_flap", "the coat flap opens: the gilt frame corner and her eyes peek out", g0(lambda: G.rcloth(rng(104), 0.9, "belt")), -25, p=0.1))
    add(Cue(t["stop"], "kerb_stop", "he stops at the kerb (a scuff on the stones)", g0(lambda: G.rstep(rng(106), "stone", "leather", 0.6)), -25))
    add(Cue(t["back"] + 2, "look_back", "he looks back at the door", g0(lambda: G.rcloth(rng(107), 0.9)), -28))
    add(Cue(t["shut"], "coat_shut", "he pulls his coat shut over her face", g0(lambda: G.rcloth(rng(108), 1.0, "belt")), -19))
    # ---- 2 theft: the salon - he lifts the painting off its hooks
    add(Cue(t["lift0"] + 6, "stool_up", "up on the step stool at the wall (wood creak, the legs knock the parquet)", lambda: G.rstool(rng(113)), -22, room="hall", send=0.3))
    add(Cue(t["lift"], "nervous_glance", "'a man in a white work coat': a nervous glance round (coat)", g0(lambda: G.rcloth(rng(112), 0.8)), -28))
    add(Cue(t["up"], "frame_lift", "'lifted the painting': the heavy frame comes up off its hooks (the frame's wood groans, hook wires scrape)",
            g0(lambda: G.rframe_lift(rng(114), 1.0, fr(t["off"] - t["up"]) + 0.2)), -17, room="hall", send=0.3))
    add(Cue(t["up"] + 2, "lift_strain", "his strain (coat)", g0(lambda: G.rcloth(rng(115), 0.7)), -28))
    add(Cue(t["off"], "hooks_free", "'off the wall': the frame comes free of the four iron hooks (clinks, a wooden knock)", g0(lambda: G.rhooks_free(rng(116))), -14, bus="hits",
            room="hall", send=0.4))
    add(Cue(t["off"] + 8, "stool_creak", "the stool creaks under the weight", g0(lambda: G.rbed_creak(rng(117), 0.7, 0.0)), -26, room="hall", send=0.3))
    add(Cue(t["look"] + 8, "coat_wrap", "the panel wrapped in his white work coat", g0(lambda: G.addm(G.rcloth(rng(119), 1.0, "belt"), np.r_[np.zeros(ns(0.25)), G.rcloth(rng(120), 0.7)])), -21))
    # ---- 2 theft: the locked door on the back-stairs landing
    add(Cue(t["grab"], "handle_grab", "his hand closes on the brass handle", g0(lambda: G.real("metalLatch", 1.1) * 0.6 if G.real("metalLatch") is not None else G.latch(rng(130), 0.6)), -23,
            room="stairs", send=0.25))
    add(Cue(t["locked"], "handle_rattle", "'the door was locked': he yanks the handle - the latch rattles, the door knocks in its frame",
            g0(lambda: G.rknob_rattle(rng(131), fr(t["panic"] - t["locked"]) + 0.3)), -13, bus="hits", room="stairs", send=0.3))
    add(Cue(t["panic"], "panic", "panic: he looks back (a quick breath, coat)", g0(lambda: G.addm(G.rcloth(rng(132), 0.9), G.breath(rng(133), "inhale", 0.6))), -24, room="stairs", send=0.2))
    C += steps(t["worker"] - 4, t["key"] - 2, "stone", "boot", -23, 3.0, "stairs", 0.3, keys=["worker"], desc="the worker comes down the steps with his keys",
               fall=(t["worker"], t["key"] - 6, 0.35), per=14, swish=lambda r: G.rkeys(r, 0.5))
    add(Cue(t["worker"] + 4, "keys_jingle", "his bunch of keys jingling as he comes", g0(lambda: G.rkeys(rng(134), 1.0)), -25, p=0.35, room="stairs", send=0.25))
    add(Cue(t["key"], "key_turn", "'a passing worker': the key slides in and turns, the bolt draws back", lambda: G.rkey_turn(rng(135)), -14, bus="hits", p=0.15, room="stairs", send=0.3))
    add(Cue(t["opened"], "door_opens", "'simply opened it': the door swings open into the street light (real latch + hinge)", g0(lambda: G.rdoor_open(rng(136), 0.9)), -18,
            room="stairs", send=0.3))
    add(Cue(t["nod"], "worker_nod", "the worker nods kindly", g0(lambda: G.rcloth(rng(137), 0.6)), -29, p=0.2))
    add(Cue(t["relief"], "relief", "the thief nods back, relieved (a soft exhale)", g0(lambda: G.breath(rng(138), "exhale", 0.8)), -25, room="stairs", send=0.2))
    C += steps(t["opened"] + 4, S["chase"], "stone", "leather", -21, 2.5, "stairs", 0.25, keys=["thief"], desc="he walks out past him into the light",
               fall=(t["go"], S["chase"] - 2, 0.0), per=14, seed=1)
    # ---- 3 chase: the empty spot, the painter, the poet, Picasso, the WANTED column
    C += steps(S["chase"], t["found"], "parquet", "leather", -27, 3.0, "hall", 0.3, keys=["w1911", "m1911"], desc="visitors pass the empty spot", lo=-10)
    add(Cue(t["painter"] + 4, "brush_dabs", "next morning: the painter at his easel (soft brush strokes on canvas)",
            g0(lambda: G.addm(*[np.r_[np.zeros(ns(k * 0.42)), G.cloth(rng(140 + k), 0.18, 0.5, 1.5, 0.0)] for k in range(4)])), -29, p=0.15, room="hall", send=0.3))
    add(Cue(t["found"], "painter_shock", "'found': he looks up - shock (a sharp intake of breath, his sleeve)",
            g0(lambda: G.addm(G.breath(rng(146), "inhale", 1.0), G.rcloth(rng(147), 0.8))), -21, room="hall", send=0.35))
    add(Cue(t["hooks"], "hooks_ring", "'four empty hooks': a faint metallic ring off the bare hooks",
            g0(lambda: G.addm(*[np.r_[np.zeros(ns(k * 0.09)), G.real(f"impactMetal_light_{k:03d}", 1.4) * 0.5] for k in range(4)]) if G.real("impactMetal_light_000") is not None
               else G.modal(0.8, [(1180, 0.4, 0.4)], rng(150))), -28, room="hall", send=0.5))
    C += steps(t["hooks"] + 40, t["cardOut"], "wood", "boot", -22, 2.5, "room", 0.25, keys=["poet", "gendarme"], desc="the gendarmes lead the poet away",
               fall=(t["poet"] - 6, t["young"] - 4, -0.3), per=15)
    add(Cue(t["poet"] + 4, "poet_protest", "the poet protests as they take his arm (a tug of coats)", g0(lambda: G.addm(G.rcloth(rng(161), 1.0, "belt"), np.r_[np.zeros(ns(0.2)), G.rcloth(rng(162), 0.7)])), -24))
    add(Cue(t["young"] - 4, "door_shut", "the door shuts behind them (off screen)", lambda: G.rdoor_close(rng(163), 1.0, 0.7), -27, p=-0.6, room="room", send=0.4, lpf=3500))
    add(Cue(t["young"] + 8, "picasso_chair", "young Picasso shifts on his chair under the questioning", g0(lambda: G.rbed_creak(rng(170), 0.7, 0.0)), -28, p=0.2, room="room", send=0.25))
    add(Cue(t["card"], "photo_card", "'Pablo Picasso': the real 1908 photo slides in beside him as a card (swish, a real paper set down)", g0(lambda: G.rcard(rng(171), 0.6)), -22))
    add(Cue(t["cardOut"], "card_out", "the card slides away", lambda: G.whoosh(rng(172), 0.5, 2500, 900, 0.4, 1.0, 1.0), -30))
    add(Cue(t["winter"] - 6, "posters_flap", "the WANTED posters flapping, yellowing in the wind", g0(lambda: G.addm(G.rpaper(rng(183), "flip", 0.8), np.r_[np.zeros(ns(0.35)), G.rpaper(rng(184), "flip", 0.6)])),
            -27, p=-0.2))
    return C


def b_cues():
    t, S = TT, SEG
    C = []
    add = C.append
    # ---- 4 the trunk
    add(Cue(t["window"] + 14, "candle_flutter", "the candle flame flutters as the window opens onto it", lambda: G.flame_up(rng(200), 0.7), -28, p=-0.3, room="room", send=0.15))
    add(Cue(t["lid"], "lid_open", "'hidden in a trunk': the lid opens (a dry hinge creak, the lid's weight settling back)", g0(lambda: G.rlid_open(rng(203))), -18, room="room", send=0.2))
    add(Cue(t["board"], "false_bottom", "'with a false bottom': the board lifts out (a scrape, a plank knocking free)", g0(lambda: G.rfalse_bottom(rng(204))), -17, room="room", send=0.2))
    add(Cue(t["board"] + 12, "reveal_glow", "the Mona Lisa in the candle light (a soft glassy shimmer)", g0(lambda: G.shimmer(rng(205), 1.4, 2093.0)), -27, room="room", send=0.4))
    add(Cue(t["board"] + 22, "smile_lean", "he leans in, smiling (coat, the floorboard)", g0(lambda: G.addm(G.rcloth(rng(206), 0.6), G.rbed_creak(rng(207), 0.35, 0.0))), -29, room="room", send=0.2))
    # ---- 5 florence: the train
    ext, inn = train_spans()
    add(Cue(ext[0] + 3, "train_pass", "'In 1913 he took it to Florence': the recorded steam train on the viaduct - whistle, chuffs, hiss, wheel clacks (ElevenLabs)",
            lambda: G.train_pass(rng(250), False), -15, p=-0.15, room="valley", send=0.3))
    if inn:
        add(Cue(inn[0] + 2, "train_inside", "inside the compartment: the same train heard through the walls (the recording low-passed)",
                lambda: G.train_pass(rng(252), True), -21, room="room", send=0.15))
    add(Cue(t["train"] + 18, "steam_burst", "a burst of steam from the cylinders", g0(lambda: G.hp(G.whoosh(rng(251), 0.9, 2500, 6000, 0.2, 1.2, 0.2)[0], 1500, 1)), -26, p=-0.3, room="valley", send=0.3))
    # the hotel: dealer + director with the magnifier
    add(Cue(t["dealer"] - 4, "magnifier", "the director bends over the painting with his magnifier", g0(lambda: G.rmagnifier(rng(260))), -26, p=-0.1, room="room", send=0.15))
    add(Cue(t["dealer"] + 10, "bed_lean", "the bed creaks as he leans over it", g0(lambda: G.rbed_creak(rng(261), 0.8)), -27, p=-0.1, room="room", send=0.2))
    add(Cue(t["director"] + 10, "exchange_look", "the dealer and the director exchange a look (coats)", g0(lambda: G.addm(G.rcloth(rng(262), 0.6), np.r_[np.zeros(ns(0.15)), G.rcloth(rng(263), 0.6)])), -28))
    add(Cue(t["director"] + 24, "proud", "the thief straightens, proud", g0(lambda: G.rcloth(rng(264), 0.6, "belt")), -29, p=0.2))
    # the evening knock
    add(Cue(t["later"] + 6, "bed_recline", "evening: he reclines on the bed, content (the bed creaks)", g0(lambda: G.rbed_creak(rng(270), 0.9, 0.8)), -24, room="room", send=0.2))
    C += steps(t["feet"] - 16, t["knock"] - 2, "wood", "boot", -25, 4.0, "room", 0.2, desc="boots coming down the corridor outside (feet shadows under the door)",
               fall=(t["feet"] - 16, t["knock"] - 4, -0.35), per=13, lpf=1200)
    for k, f in enumerate(t["knocks"]):
        add(Cue(f, "police_knock", f"'the police knocked on his door': knock {k + 1}/3 - a firm knuckle knock on the wooden door (real)", g0(lambda k=k: G.rknock(rng(272 + k), 1.0, k)), -9,
                bus="hits", p=-0.3, room="room", send=0.3, cap=-6.0))
        add(Cue(f + 1, "door_rattle", f"the door shakes in its frame (knock {k + 1})", g0(lambda k=k: G.rdoor_rattle(rng(280 + k), 0.8 if k < 2 else 1.0)), -24, p=-0.3, room="room", send=0.25))
    add(Cue(t["jolt"], "jolt_up", "he jolts upright (the bed, his shirt)", g0(lambda: G.addm(G.rbed_creak(rng(276), 1.1, 1.2), G.rcloth(rng(277), 1.0))), -20, room="room", send=0.2))
    add(Cue(t["flood"], "door_open_police", "the door opens: the police in the doorway (real latch + hinge)", g0(lambda: G.rdoor_open(rng(278), 0.85)), -18, p=-0.3, room="room", send=0.3))
    add(Cue(t["flood"] + 10, "police_step_in", "a gendarme steps in (boot on the boards)", g0(lambda: G.rstep(rng(279), "wood", "boot", 1.0)), -22, p=-0.25, room="room", send=0.25))
    # ---- 6 the prison
    add(Cue(t["open"], "cell_door", "'served only seven months': the cell door's bolt is drawn, the iron clanks, the heavy door groans open",
            lambda: G.rcell_door(rng(330)), -12, bus="hits", p=0.25, room="prison", send=0.45))
    add(Cue(t["squint"], "shade_eyes", "he squints and shades his eyes", g0(lambda: G.rcloth(rng(332), 0.7)), -28, room="prison", send=0.2))
    add(Cue(t["stand"] + 2, "stand_up", "he gets up off the stone floor (coat, a scuff)", g0(lambda: G.addm(G.rcloth(rng(333), 0.9), np.r_[np.zeros(ns(0.35)), G.rstep(rng(334), "stone", "leather", 0.6)])),
            -24, room="prison", send=0.3))
    C += steps(t["walk"], S["twist"] + 4, "stone", "leather", -22, 2.5, "prison", 0.4, desc="he walks out into the light", fall=(t["walk"] + 4, S["twist"], 0.0), per=15, seed=2)
    return C


def c_cues():
    t, S = TT, SEG
    C = []
    add = C.append
    # ---- 7 the 1910 salon
    C += steps(S["twist"], t["news0"], "parquet", "leather", -23, 3.0, "hall", 0.35, desc="visitors walk right past it", fall=(S["twist"] + 10, t["news0"] - 6, 0.2), per=16)
    add(Cue(t["walked"] - 2, "yawn", "a man in a bowler yawns right in front of it (a soft breathy yawn)", g0(lambda: G.breath(rng(400), "yawn", 1.0)), -27, room="hall", send=0.3, lpf=3500))
    add(Cue(t["visitors"] - 4, "lady_look", "a lady beside him looks up at the big painting (silk)", g0(lambda: G.rcloth(rng(401), 0.6)), -30, room="hall", send=0.3))
    # ---- 7 the newspapers over the roofs (slower, two editions settle in front of us)
    n0, n1 = t["news0"], t["news1"]
    dens = kf([(0, 0.0), (n0, 0.9), (t["newspapers"], 0.7), (n1, 0.3), (TOTAL, 0.0)])
    nd = n1 - n0
    dd = dens[n0:n1]
    add(Cue(n0, "papers_flock", "a flock of 1911 newspapers flying over the Paris roofs (flutter texture + real page flaps)",
            g0(lambda: G.addm(G.papers_flock(ns(fr(nd)), rng(410), np.interp(np.arange(ns(fr(nd))) / SR, np.arange(len(dd)) / FPS, dd)) * 0.7,
                              *[G.pan(np.r_[np.zeros(ns(k * fr(nd) / 9)), G.rpaper(rng(470 + k), "flip", 0.5)], (-0.7, 0.6, -0.3, 0.8, -0.8, 0.2, 0.5, -0.5, 0.0)[k]) for k in range(9)])), -21))
    add(Cue(t["newspapers"] + 4, "paper_swoop", "'newspapers': one sheet swoops in close with the portrait (a real page flap + air)",
            lambda: (G.addm(G.paper_swoop(rng(411), 1.0)[0] * 0.6, np.r_[np.zeros(ns(0.62)), G.rpaper(rng(412), "flip", 1.0)]), 0.7), -17))
    add(Cue(t["all"] + 2, "edition_1", "'all over the world': an edition settles in front of us (paper)", g0(lambda: G.rpaper(rng(413), "open", 0.9)), -20))
    add(Cue(t["world"] - 2, "edition_2", "...the second edition settles beside it", g0(lambda: G.rpaper(rng(414), "flip", 0.9)), -20))
    # ---- 7 back on the hooks: the press flashes, the gasp (v1, liked)
    flashes = [(t["came"] + 1, 0), (t["famous"] - 2, 0), (t["earth"] - 2, 0), (t["came"] - 1, 1), (t["painting"], 1), (t["back_end"] - 6, 1),
               (t["most"], 2), (t["painting"] + 9, 2), (t["earth"] + 7, 2)]
    for k, (f, ph) in enumerate(sorted(flashes)):
        if f < n1:
            continue
        p = (-0.5, 0.0, 0.5)[ph]
        add(Cue(f, "mag_flash", f"a press photographer fires his magnesium flash lamp (photographer {ph + 1}: a real pop + the powder's 'fffoomp')",
                g0(lambda k=k: G.rflash(rng(430 + k), 1.0)), -14 + (1.5 if k == 0 else 0.0), p=p, bus="hits", room="hall", send=0.3))
        add(Cue(f + 1, "box_shutter", f"his box camera's shutter clacks (photographer {ph + 1}, real)", g0(lambda k=k: G.rshutter_box(rng(450 + k))), -24, p=p, room="hall", send=0.2))
    add(Cue(t["came"] + 4, "crowd_gasp", "'it came back': the crowd gasps", lambda: (G.crowd_gasp(rng(470), 16, 0.3), 0.05), -15, room="hall", send=0.35))
    add(Cue(t["came"] + 30, "officials", "the two officials beside it, proud (coats)", g0(lambda: G.rcloth(rng(471), 0.6, "belt")), -31, p=0.3))
    # ---- 7 'it was the beginning': the era morph, phones
    e0, e1 = t["era0"], t["era1"]
    add(Cue(e0, "era_morph", "'it was the beginning': the crowd morphs into today's tourists with phones (time air + pops)", g0(lambda: G.era_morph(rng(480), fr(e1 - e0) + 0.3)), -19,
            room="gallery", send=0.2))
    rph = rng(481)
    shots_ph = sorted(set(int(x) for x in np.r_[(e0 + e1) // 2 + np.cumsum(rph.exponential(8.0, 40))]))
    shots_ph = [f for f in shots_ph if f < t["man"] - 2]
    for k, f in enumerate(shots_ph):
        add(Cue(f, "phone_shutter", f"a phone camera shutter in the crowd ({k + 1}/{len(shots_ph)})", g0(lambda k=k: G.phone_shutter(rng(490 + k), 1.0)),
                -27 - 4 * rph.random(), p=float(rph.uniform(-0.8, 0.8)), room="gallery", send=0.25))
    # ---- 8 the name
    r0, r1 = t["man"] - 4, t["madeFamous"] + 6
    add(Cue(r0, "reflection", "'and the man who made it famous?': in the glass the thief in his 1911 coat appears (eerie glassy swell)",
            g0(lambda: G.addm(G.shimmer(rng(543), fr(r1 - r0) + 1.2, 1567.98), G.whoosh(rng(544), fr(r1 - r0) + 0.8, 3000, 600, 0.6, 1.2, 0.4, 2.0)[0] * 0.6)), -20,
            bus="hits", room="sky", send=0.35))
    C += reveal_cues()
    # ---- 8b the 2025 night gallery
    arrive = t["louvre"] - 4
    C += steps(S["cliff"], t["impact"], "marble", "sneaker", -22, 3.0, "gallery", 0.3, swish=G.vest_swish, desc="two thieves in hi-vis vests hurry in to the crown case",
               fall=(S["cliff"] + 6, arrive - 8, 0.1), per=10.9)
    imp = t["impact"]
    add(Cue(imp, "strike", "the first one drives his gloved fist into the far pane (swing)", lambda: G.strike_swing(rng(560), 1.0), -20, p=0.05))
    add(Cue(imp, "glass_shatter", "'robbed again': the crown case's glass bursts toward us, pieces rain on the floor (real glass impacts layered + synth spray)",
            lambda: (G.rglass_shatter(rng(561), 1.0), 0.0), -7, bus="hits", room="gallery", send=0.3))
    add(Cue(imp + 14, "reach_in", "he reaches in through the broken pane (glass crunch, a jewel clink)",
            g0(lambda: G.addm(G.rcloth(rng(562), 0.6), np.r_[np.zeros(ns(0.25)), G.real("impactGlass_light_002", 1.2) * 0.5 if G.real("impactGlass_light_002") is not None else G.glass_clink(rng(563), 0.4)],
                              np.r_[np.zeros(ns(0.5)), G.rkeys(rng(564), 0.4)])), -22, p=0.05, room="gallery", send=0.25))
    add(Cue(imp - 20, "lookout", "the other keeps watch, head turning (vest)", g0(lambda: G.vest_swish(rng(565), 1.0)), -30, p=0.3))
    return C


def reveal_cues():
    """the name unlock (reveal.tsx REVEAL_TIMES) + the 1909 police photo card: the video-01 glitch / decrypt / padlock sounds"""
    t = TT
    C = []
    add = C.append
    R0, L0, L1, CL = t["R0"], t["LOCK0"], t["LOCK1"], t["CLICK"]
    add(Cue(R0, "decrypt_boot", "'His name was…': the encrypted lines boot up (glitch burst, RGB tearing)", g0(lambda: G.glitch_burst(rng(700), 0.33, 1.0, 1900)), -17, bus="hits",
            room="sky", send=0.15))
    for k, f in enumerate((R0 + 21, R0 + 29)):
        add(Cue(f, "decrypt_hiccup", f"decrypt hiccup {k + 1}", g0(lambda k=k: G.glitch_burst(rng(701 + k), 0.1, 0.8, 2400)), -23, bus="hits"))
    add(Cue(R0 + 2, "decrypt_chatter", "scrambled characters cycling: digital chatter thinning out as the letters lock",
            g0(lambda: G.decrypt_chatter(rng(705), fr(L1 - R0 - 2) + 0.03, 34, 10)), -20, bus="hits", room="sky", send=0.1))
    name = "VINCENZOPERUGGIA"
    locks = sorted({int(math.floor(L0 + (k * (L1 - L0)) / (len(name) - 1) + 0.5)) for k in range(len(name))})
    penta = [440.0, 493.88, 554.37, 659.25, 739.99, 880.0, 987.77, 1108.73, 1318.51, 1479.98, 1760.0, 1975.53, 2217.46, 2637.02, 2959.96, 3520.0]
    for k, f in enumerate(locks):
        add(Cue(f, "letter_lock", f"letter {k + 1}/{len(locks)} locks in (tick + ping, rising)", g0(lambda k=k: G.letter_lock(rng(710 + k), penta[min(k, 15)])), -25 + 0.25 * k,
                p=-0.4 + 0.05 * k, bus="hits", room="sky", send=0.15))
    add(Cue(CL, "padlock_click", "the padlock CLICKS open (shackle snap, spring ring)", lambda: G.padlock_click(rng(730)), -10, bus="hits", room="sky", send=0.15))
    add(Cue(CL, "low_hit_name", "...and a low hit as VINCENZO PERUGGIA locks in", g0(lambda: G.low_hit(rng(731), 43.65)), -14, bus="hits", room="sky", send=0.2))
    D0, D1 = t["DATE0"], t["DATE1"]
    add(Cue(D0, "date_chatter", "1881–1925 decrypts under the name (softer chatter)", g0(lambda: G.decrypt_chatter(rng(735), fr(D1 - D0) + 0.05, 26, 12, 2000, 6000)), -26, bus="hits"))
    for i in range(8):
        f = int(math.floor(D0 + 2 + (i * (D1 - D0 - 2)) / 7 + 0.5))
        add(Cue(f, "date_lock", f"date digit {i + 1}/8 locks", g0(lambda i=i: G.tick(rng(740 + i), 2600 + 120 * i, 0.8, 0.025)), -29, bus="hits"))
    C0, C1 = t["CARD0"], t["CARD1"]
    add(Cue(C0, "card_slide", "the 1909 police photograph slides in as an archive card (swish, a real paper set down)", g0(lambda: G.rcard(rng(750), fr(C1 - C0))), -18, room="sky", send=0.1))
    add(Cue(C1 + 2, "shutter", "a soft old shutter click + faint flash as it settles", g0(lambda: G.shutter_soft(rng(751))), -17, room="sky", send=0.15))
    add(Cue(C1 + 8, "photo_shimmer", "the light sweep across the photo (very soft glass shimmer)", g0(lambda: G.shimmer(rng(752), 1.0)), -29, room="sky", send=0.3))
    A0 = t["ALARM0"]
    add(Cue(A0, "alarm_hit", "the alarm: the frame pulses red (a hard electric jolt into the bell)", g0(lambda: G.addm(G.glitch_burst(rng(760), 0.2, 1.0, 1300), G.low_hit(rng(761), 49.0, 0.7, 1.2))), -13,
            bus="hits", room="gallery", send=0.2))
    add(Cue(A0 + 2, "card_shudder", "the photo card shudders (paper)", g0(lambda: G.rpaper(rng(762), "flip", 0.6)), -27))
    add(Cue(A0 + 3, "crowd_gasp_alarm", "the crowd gasps at the alarm", lambda: (G.crowd_gasp(rng(763), 14, 0.25), 0.05), -19, room="gallery", send=0.35))
    return C


def year_cues():
    """the big year label (overlays.tsx): a soft flip + tick + faint RGB crackle on every change"""
    C = []
    for k, (f, y) in enumerate(BT.year_changes()):
        if y is None or f < 5:
            continue
        big = y in (1516, 2025)
        C.append(Cue(f, "year_flip", f"the year flips to {y}", g0(lambda k=k, big=big: G.year_flip(rng(800 + k), 1.0, big)), -24 if big else -27, bus="hits" if big else "main"))
    return C


def cues():
    return tr_cues() + a_cues() + b_cues() + c_cues() + year_cues()


# ================================================================ render
ROOMS = {
    "street": dict(rt60=0.9, seed=41, pre=0.01, hf=1.6, early=[(0.021, 0.4, -0.6), (0.047, 0.3, 0.6), (0.083, 0.2, -0.2)]),
    "hall": dict(rt60=2.4, seed=42, pre=0.028, hf=1.3, early=[(0.035, 0.3, -0.5), (0.061, 0.25, 0.55), (0.097, 0.2, 0.0)]),
    "stairs": dict(rt60=1.2, seed=43, pre=0.008, hf=1.2, early=[(0.012, 0.4, -0.4), (0.026, 0.35, 0.5)]),
    "room": dict(rt60=0.45, seed=44, pre=0.004, hf=1.6, early=[(0.007, 0.4, -0.5), (0.013, 0.3, 0.5)]),
    "prison": dict(rt60=1.6, seed=45, pre=0.01, hf=1.0, early=[(0.014, 0.45, -0.5), (0.029, 0.35, 0.5), (0.045, 0.25, 0.0)]),
    "valley": dict(rt60=2.8, seed=46, pre=0.05, hf=1.6, early=[(0.21, 0.35, -0.6), (0.43, 0.25, 0.6)]),
    "gallery": dict(rt60=1.9, seed=47, pre=0.02, hf=1.2, early=[(0.025, 0.35, -0.5), (0.05, 0.3, 0.5), (0.08, 0.2, 0.0)]),
    "sky": dict(rt60=2.6, seed=48, pre=0.03, hf=1.0, early=[(0.05, 0.3, -0.5), (0.09, 0.25, 0.5)]),
}
BED_OFFSET, EVENT_OFFSET = 10.0, 7.0     # dB on every bed / event level above (the whole design sits this much closer to the voice)
TRIM_REQ = {"main": 2.0, "hits": 3.0}   # min LU the voice stays above each event (speech band, pre-duck) on spoken words
SPEECH_BAND = (250.0, 5000.0)
TRIM_MAX = 12.0
BUS_CEIL = {"main": 10 ** (-9 / 20), "hits": 10 ** (-4 / 20)}   # SFX bus sample ceilings before the master gain (hits: room for the knocks)
PEAK_CAP = {"main": 10 ** (-12 / 20), "hits": 10 ** (-10 / 20)}  # max sample peak of one event before the master gain
END_FADE = 0.8                          # s: the black tail into the last frame (the low hit rings out)


def source_hash():
    h = hashlib.sha1()
    for f in ("sfx_mona.py", "sfx_mona_gen.py", "sfx_onoda_gen.py", "dsp.py", "beats_mona.py"):
        h.update(open(os.path.join(HERE, f), "rb").read())
    h.update(open(beats_mona.CACHE, "rb").read())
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
            k = ns(c.cut - t0)
            if 0 < k < x.shape[1]:
                x = fades(x[:, :k], 0.0, 0.03)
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
    import mix_mona
    from dsp import write_wav
    v = st(mix_mona.voice_for_mix())
    buses, C = render(integrated(v), print)
    os.makedirs(AUD, exist_ok=True)
    write_wav(os.path.join(AUD, "sfx.wav"), buses["main"] + buses["hits"])
    for c in sorted(C, key=lambda c: c.t):
        print(f"{c.t:7.3f}  {c.frame:5d}  {c.name:<16} {c.lvl:+4.0f} {c.trim:+5.1f}  {c.desc}")
    print(f"wrote {os.path.join(AUD, 'sfx.wav')} (dry, before ducking; run mix_mona.py for the mix)")


if __name__ == "__main__":
    main()
