# Video 04 "Struck Seven Times" SFX: every sound effect + ambience bed as a cue list timed to the edit (engine copied from
# sfx_yama.py). Tone: serious storm film with a dry edge - each bolt is a REAL close-strike recording (sharp crack, low boom,
# long rumble tail, a little synthetic snap on top) re-pitched / layered / EQ'd so no two of the seven hits on the hero sound
# alike, and they grow; the world ducks under each hero hit. Rain, thunder, the old pickup, the bear, water, pebbles, gravel,
# fishing reel, transformer, burning hair are ElevenLabs SFX v3 recordings (assets/sfx/elevenlabs/gh04_*.mp3); footsteps, doors,
# cloth, wood, metal are Kenney CC0 recordings; wind, birds, room tones, water lap, sparks, smoke / steam hiss, slosh are
# synthesized (sfx_lightning_gen.py). Levels: an EVENT's level is its max momentary loudness in LU vs the voice's integrated
# loudness; a BED's level is its integrated loudness vs the voice (before its automation curve). Events are auto-trimmed so
# the voice stays on top.
# Timing: beats_lightning.py - every cue takes the shot files' own beat when the edit exports it (B2, B9, T5, ARC, TREE_HIT,
# YARD_STRIKE, OFFICE_STRIKE / JUMP, REVEAL_TIMES, the shot table) and otherwise falls back to the word anchors of timeline.ts
# (the formulas below mirror the shot files), so a re-timed edit is one `--dump` away.
#   python tools/audio/sfx_lightning.py   -> videos/04-lightning/audio/sfx.wav (dry, before ducking) + cue printout
import hashlib
import math
import os
import sys
import zlib
import numpy as np
from dsp import SR, ns, rng, dbg, lp, hp, bp, pan, st, place, fades, make_ir, convolve_st, momentary, momentary_max, integrated
import sfx_mona_gen as G
import sfx_onoda_gen as O
import sfx_yama_gen as Y
import sfx_lightning_gen as L
import beats_lightning

BT = beats_lightning.Beats()
B = BT.B
FPS = beats_lightning.FPS
DUR = BT.DUR
N = ns(DUR)
HERE = os.path.dirname(os.path.abspath(__file__))
AUD = beats_lightning.AUD
TOTAL = BT.TOTAL
SEG = BT.SEG
W = BT.W
at, beat = BT.at, BT.beat


def fr(f):
    return f / FPS


class Cue:
    def __init__(self, frame, name, desc, gen, lvl, p=0.0, room=None, send=0.0, bus="main", cut=None, lpf=None, dt=0.0, kind="event", cap=None, fout=0.03,
                 trim_max=None, req=None):
        self.frame, self.t = int(frame), frame / FPS + dt
        self.cap = cap
        self.name, self.desc, self.gen, self.lvl = name, desc, gen, lvl
        self.p, self.room, self.send, self.bus, self.cut, self.lpf, self.kind = p, room, send, bus, cut, lpf, kind
        self.fout = fout
        self.trim_max, self.req = trim_max, req
        self.trim, self.measured = 0.0, None


class Bed:
    """(name, frames [a, b), gen(n, r, t0) -> stereo, level LU vs voice (integrated, before `auto`), fade-in / -out frames,
    auto = [(frame, gain)] keys over the video (linear, piecewise) or None, room send)"""

    def __init__(self, name, a, b, gen, lvl, fin=8, fout=8, auto=None, room=None, send=0.0, desc=""):
        self.name, self.a, self.b, self.gen, self.lvl, self.fin, self.fout, self.auto = name, int(a), int(b), gen, lvl, fin, fout, auto
        self.room, self.send, self.desc = room, send, desc


def g0(fn):
    return lambda: (fn(), 0.0)


def kf(pts):
    """per-frame linear automation from [(frame, gain)]"""
    pts = sorted(pts, key=lambda p: p[0])
    return np.interp(np.arange(TOTAL), [p[0] for p in pts], [p[1] for p in pts])


def curve(vals):
    return np.interp(np.arange(N) / SR, np.arange(len(vals)) / FPS, np.asarray(vals, float))


# ================================================================ the shared timeline of the sound (frames)
def T():
    S = SEG
    t = {}
    wi = W["indoors"]
    t["hookFar"] = S["hook"] + 7
    t["hookBig"] = beat("w_fifteen", "fifteen")
    t["hookHit"] = beat("w_seven1", "seven#1")
    t["win"] = beat("b2_win", S["tower"] + 80)
    t["farWin"] = S["tower"] + 80 + 22
    t["towerHit"] = beat("b2_hit", "hit#2")
    t["run0"] = t["towerHit"] + 13
    t["hit1"] = beat("b2_hithim", "hit#3")
    t["shoe"] = beat("b2_shoe", "burned#1")
    t["tree"] = beat("tree_hit", W["tree"] - 11)
    t["arc"] = beat("arc", W["window"] - 28)
    t["brows"] = W["eyebrows"] - 2
    t["knocked"] = W["knocked"]
    t["rolled"] = W["rolled"]
    t["stop"] = W["rolled"] + 18
    t["wake"] = W["rolled"] + 27
    t["yard"] = beat("yard_strike", W["found"])
    t["officeFlash"] = beat("office_strike", wi - 7)
    t["officeJump"] = beat("office_jump", wi + 6)
    o = S["office"]
    t["spark0"] = o + B.get("t5_spark0", wi - o - 5)
    t["spark1"] = o + B.get("t5_spark1", wi - o + 4)
    t["smoke5"] = o + B.get("t5_smoke", wi - o + 11)
    t["sniff"] = o + B.get("t5_sniff", wi - o + 17)
    t["fire5"] = o + B.get("t5_fire", W["fire2"] - o - 19)
    t["grab5"] = o + B.get("t5_grab", W["fire2"] - o - 10)
    t["slap5"] = o + B.get("t5_slap", W["fire2"] - o + 1)
    t["canSet"] = W["can"] + 1
    t["touch"] = W["inCase"] - 6
    t["hit5"] = W["struck2"]
    t["fire6"] = W["hair2"] - 14
    t["crawl"] = W["crawled"]
    t["reach"] = W["crawled"] + 12
    t["grab6"] = W["crawled"] + 20
    t["pour"] = W["poured"] + 2
    t["relief"] = W["poured"] + 30
    t["thunder7"] = W["coworkers"] - 12
    t["afraid"] = W["afraid"]
    t["flash7"] = W["sat"] - 8
    t["sat"] = W["sat"]
    t["hit6"] = W["six"] + 8
    t["pond"] = beat("b9_pond", S["pond"])
    t["hit7"] = beat("b9_hit", "hit#9")
    t["bear"] = beat("b9_bear", S["bear"])
    t["steal"] = beat("b9_steal", "steal")
    t["bolt10"] = W["twice"] - 14
    for k in ("r0", "lock_r0", "lock_r1", "lock_s0", "lock_s1", "click", "date0", "date1", "card0", "sweep0"):
        t["rv_" + k] = beat("rv_" + k, {"r0": S["name"] + 8, "lock_r0": "roy-1", "lock_r1": "roy>-3", "lock_s0": "sullivan+1", "lock_s1": BT.B["voice_end"] - 3,
                                        "click": BT.B["voice_end"], "date0": BT.B["voice_end"] + 4, "date1": BT.B["voice_end"] + 15, "card0": BT.B["voice_end"] + 8,
                                        "sweep0": BT.B["voice_end"] + 42}[k])
    t["voiceEnd"] = B["voice_end"]
    return t


TT = T()
HITS = [TT["hit1"], TT["arc"], TT["yard"], TT["officeJump"], TT["hit5"], TT["hit6"], TT["hit7"]]   # the seven hits on the hero, in order

ROOMS = {
    "street": dict(rt60=0.8, seed=41, pre=0.01, hf=1.6, early=[(0.019, 0.4, -0.6), (0.043, 0.3, 0.6), (0.079, 0.2, -0.2)]),
    "room": dict(rt60=0.5, seed=44, pre=0.004, hf=1.6, early=[(0.007, 0.4, -0.5), (0.013, 0.3, 0.5)]),
    "valley": dict(rt60=2.8, seed=46, pre=0.05, hf=1.6, early=[(0.21, 0.35, -0.6), (0.43, 0.25, 0.6)]),
    "sky": dict(rt60=2.6, seed=48, pre=0.03, hf=1.0, early=[(0.05, 0.3, -0.5), (0.09, 0.25, 0.5)]),
}
BED_OFFSET, EVENT_OFFSET = 10.0, 7.0
TRIM_REQ = {"main": 2.0, "hits": 0.0}
TRIM_CAP = {"main": 12.0, "hits": 6.0}
SPEECH_BAND = (250.0, 5000.0)
BUS_CEIL = {"main": 10 ** (-9 / 20), "hits": 10 ** (-3 / 20)}
PEAK_CAP = {"main": 10 ** (-12 / 20), "hits": 10 ** (-6 / 20)}
END_FADE = 1.8


def seed_of(*a):
    return zlib.crc32("|".join(str(x) for x in a).encode()) % 100000


# ================================================================ beds
def beds():
    S = SEG
    t = TT
    o = S["office"]
    E = TOTAL
    sun_end = t["yard"]

    def rainbed(kind, offs=(0.0, 9.3, 17.7)):
        return lambda n, r, t0: L.rain(kind, n, r, offs)

    def windbed(pts):
        return lambda n, r, t0: L.wind(n, r, np.interp((t0 + np.arange(n) / SR) * FPS, [p[0] for p in pts], [p[1] for p in pts]))

    bd = []
    add = bd.append
    # ---- rain (recordings): the storm over the valley (1a), the ridge in 1942, the 1969 downpour, the yard after the strike, ...
    add(Bed("rain_valley", 0, S["tower"] + 6, rainbed("far"), -25, 4, 28, auto=[(0, 0.85), (S["oneMan"], 1.0), (S["tower"], 0.9)], room="valley", send=0.15,
            desc="1a-1b: rain walking across the valley (the heavy-rain recording heard across a valley)"))
    add(Bed("rain_ridge", S["oneMan"] + 20, S["road"] + 8, rainbed("out", (4.0, 14.1, 23.0)), -26, 28, 14,
            auto=[(S["oneMan"] + 20, 0.0), (S["tower"] + 10, 0.8), (t["win"], 0.55), (t["towerHit"] - 20, 0.7), (t["towerHit"], 1.0), (S["ground"], 1.0), (S["road"], 0.9)],
            desc="2a-2c: 1942 storm on the summit (heavy forest rain, thinner inside the cabin shot)"))
    add(Bed("rain_1969", S["road"] - 2, S["yard"] + 4, rainbed("out", (1.0, 11.5, 21.0)), -25, 10, 14,
            auto=[(S["road"], 1.0), (t["arc"] - 14, 1.0), (t["arc"] - 4, 0.3), (S["cliff"] - 14, 0.3), (S["cliff"] - 4, 1.0), (S["yard"] - 6, 1.0), (S["yard"] + 4, 0.0)],
            desc="3a-3c: the 1969 summer downpour outside (dips while we are inside the cab)"))
    add(Bed("rain_cab", t["arc"] - 20, S["cliff"] + 6, lambda n, r, t0: L.rain("cab", n, r), -22, 10, 12,
            auto=[(t["arc"] - 20, 0.0), (t["arc"] - 8, 1.0), (S["cliff"] - 8, 1.0), (S["cliff"] + 6, 0.0)], room=None,
            desc="3a-arc / 3b-cab: rain drumming on the pickup roof, heard inside the cab"))
    add(Bed("rain_yard", t["yard"] - 2, o + 14, rainbed("out", (2.0, 12.0, 21.5)), -26, 6, 14,
            auto=[(t["yard"], 0.0), (t["yard"] + 4, 0.15), (t["yard"] + 30, 1.0), (o + 4, 0.85)],
            desc="4: the summer storm arrives right after the transformer is hit (rain rising over a second)"))
    add(Bed("rain_window_office", o - 8, S["can"] + 8, lambda n, r, t0: L.rain("window", n, r), -25, 12, 14,
            auto=[(o - 8, 0.0), (o + 6, 0.9), (t["officeFlash"], 1.0), (S["can"], 0.9)], room="room", send=0.15,
            desc="5a: rain on the ranger-station window, heard indoors"))
    add(Bed("rain_lot", S["coworkers"] - 6, S["coworkers"] + 52, rainbed("light"), -32, 20, 10,
            auto=[(S["coworkers"] - 6, 0.0), (S["coworkers"] + 12, 1.0), (S["coworkers"] + 52, 0.4)],
            desc="7a: a light drizzle over the lot"))
    add(Bed("rain_window_home", S["coworkers"] + 76, S["trail"] + 6, lambda n, r, t0: L.rain("window", n, r, (3.0, 12.4, 21.0)), -26, 12, 12, room="room", send=0.12,
            desc="7b: rain on the living-room window, heard indoors"))
    add(Bed("rain_trail", S["trail"] - 4, S["pond"] + 8, rainbed("out", (6.0, 16.0, 25.0)), -27, 12, 14,
            auto=[(S["trail"] - 4, 0.0), (S["trail"] + 10, 0.8), (t["hit6"], 1.0), (S["pond"], 0.6)],
            desc="8: rain through the forest on the trail"))
    add(Bed("rain_storm", S["storm"] - 6, S["hats"] + 14, rainbed("far", (1.0, 8.0, 15.0)), -27, 12, 30, room="valley", send=0.15,
            auto=[(S["storm"] - 6, 0.0), (S["storm"] + 12, 0.9), (S["hats"] - 8, 0.8), (S["hats"] + 14, 0.0)],
            desc="10a: the storm far across the mountains at sunset"))
    add(Bed("rain_museum", S["hats"] - 8, S["name"] + 20, lambda n, r, t0: L.rain("window", n, r), -38, 16, 40, room="room", send=0.1,
            auto=[(S["hats"] - 8, 0.0), (S["hats"] + 20, 1.0), (S["name"] - 10, 0.5), (S["name"] + 20, 0.0)],
            desc="10b: the storm outside the museum, very faint through glass"))
    # ---- wind
    add(Bed("wind_storm1", 0, S["road"] + 8, windbed([(0, 0.55), (S["oneMan"], 0.4), (S["tower"], 0.95), (t["win"], 0.55), (t["towerHit"], 0.85), (S["ground"], 0.7), (S["road"], 0.4)]), -33, 4, 12,
            desc="1-2: wind over the overlook and the summit (gusts at the tower)"))
    add(Bed("wind_1969", S["road"] - 2, t["yard"] + 4, windbed([(S["road"], 0.4), (t["arc"] - 10, 0.4), (t["arc"], 0.15), (S["cliff"] - 8, 0.15), (S["cliff"], 0.55), (t["yard"] - 10, 0.5)]), -35, 10, 14,
            desc="3: wind along the mountain road; the gorge at the cliff edge"))
    add(Bed("wind_yard", S["yard"] - 4, o + 10, windbed([(S["yard"], 0.35), (t["yard"] - 6, 0.4), (t["yard"] + 4, 1.0), (o, 0.9)]), -34, 8, 12,
            desc="4: a soft summer breeze that turns into the storm wind after the strike"))
    add(Bed("wind_office", o - 4, S["can"] + 6, windbed([(o, 0.3), (t["officeFlash"], 0.45), (S["can"], 0.2)]), -41, 10, 10, room="room", send=0.2,
            desc="5a: wind around the station walls, heard inside"))
    add(Bed("wind_1973", S["can"] - 4, S["coworkers"] + 40, windbed([(S["can"], 0.2), (S["chase"], 0.3), (S["out"], 0.5), (t["hit5"] - 10, 0.8), (t["hit5"] + 6, 0.35), (S["pour"], 0.35),
                                                                     (S["coworkers"], 0.45), (S["coworkers"] + 40, 0.5)]), -34, 12, 14,
            desc="5b-7a: a breeze, rising as the cloud comes over the truck, a hush after the strike"))
    add(Bed("wind_trail", S["trail"] - 4, S["pond"] + 6, windbed([(S["trail"], 0.5), (t["hit6"], 0.7), (S["pond"], 0.3)]), -35, 12, 10,
            desc="8: wind in the trees on the trail"))
    add(Bed("wind_pond", S["pond"] - 4, S["storm"] + 6, windbed([(S["pond"], 0.18), (t["hit7"], 0.2), (S["bear"], 0.2), (S["storm"], 0.4)]), -38, 12, 12,
            desc="9: a light breeze at the pond"))
    add(Bed("wind_storm2", S["storm"] - 4, S["hats"] + 20, windbed([(S["storm"], 0.4), (t["bolt10"], 0.8), (S["hats"], 0.5)]), -33, 12, 24,
            desc="10a: the porch above the storm, wind and a far howl"))
    add(Bed("wind_end", S["name"] - 16, E, windbed([(S["name"], 0.3), (E, 0.2)]), -40, 30, 8,
            desc="11: a soft wind over the photograph, fading with the end"))
    # ---- sunny life
    add(Bed("birds_yard", S["yard"] - 4, t["yard"] + 2, lambda n, r, t0: L.songbirds(n, r, 0.8, 1.0) * 0.8 + L.insects(n, r, 0.5), -33, 10, 3,
            desc="4: a sunny front yard: songbirds and summer insects (they stop dead at the strike)"))
    add(Bed("transformer_hum", S["yard"] - 2, t["yard"] + 1, lambda n, r, t0: L.transformer_hum(n, r), -36, 12, 2,
            auto=[(S["yard"] - 2, 0.5), (t["yard"] - 25, 0.8), (t["yard"] - 3, 1.3)], room="street", send=0.1,
            desc="4: the pole transformer buzzing, rising until the pop"))
    add(Bed("birds_can", S["can"] - 4, S["chase"] + 8, lambda n, r, t0: L.songbirds(n, r, 0.5, 1.2) * 0.7 + L.insects(n, r, 0.4), -38, 14, 14,
            desc="5b: a sunny lay-by: far songbirds and insects"))
    add(Bed("insects_1973", S["chase"] - 4, t["hit5"] - 8, lambda n, r, t0: L.insects(n, r, 0.5), -42, 14, 6,
            auto=[(S["chase"], 1.0), (S["out"], 0.7), (t["hit5"] - 24, 0.2), (t["hit5"] - 8, 0.0)],
            desc="6a-6b: summer insects, thinning as the cloud closes over the road"))
    add(Bed("birds_return", t["relief"] - 12, S["coworkers"] + 20, lambda n, r, t0: L.songbirds(n, r, 0.45, 1.3) + L.insects(n, r, 0.3), -40, 24, 12,
            auto=[(t["relief"] - 12, 0.0), (t["relief"] + 12, 1.0), (S["coworkers"], 0.8), (S["coworkers"] + 20, 0.4)],
            desc="6c: the birds come back after the water (relief)"))
    add(Bed("birds_pond", S["pond"] - 4, S["storm"] + 6, lambda n, r, t0: L.songbirds(n, r, 0.9, 1.0) + L.insects(n, r, 0.45), -34, 12, 14,
            auto=[(S["pond"], 1.0), (t["hit7"] - 2, 1.0), (t["hit7"] + 1, 0.0), (t["hit7"] + 36, 0.15), (S["bear"] - 8, 0.2), (S["bear"], 0.0), (t["steal"] + 6, 0.0),
                  (S["storm"] - 10, 0.35), (S["storm"] + 6, 0.0)],
            desc="9: pond-side birds and insects; they stop at the strike and stay hushed for the bear"))
    add(Bed("pond_lap", S["pond"] - 4, S["storm"] + 6, lambda n, r, t0: L.pond_lap(n, r, 1.0), -37, 12, 14, room="valley", send=0.1,
            auto=[(S["pond"], 1.0), (t["hit7"], 1.0), (t["hit7"] + 6, 0.7), (S["storm"] + 6, 0.5)],
            desc="9: small waves lapping at the pond edge"))
    # ---- engines
    add(Bed("truck_1969_out", S["road"] - 2, t["arc"] - 6, lambda n, r, t0: L.engine("drive", n, r), -25, 8, 12,
            auto=[(S["road"], 0.85), (t["tree"], 1.0), (t["arc"] - 18, 0.8), (t["arc"] - 6, 0.0)], desc="3a-drive/tree: the old pickup driving through the downpour (seen from outside)"))
    add(Bed("truck_1969_cab", t["arc"] - 16, t["stop"] + 4, lambda n, r, t0: lp(L.engine("drive", n, r, 0.97), 700, 2) * 1.6 + 0 * n, -25, 8, 18,
            auto=[(t["arc"] - 16, 0.0), (t["arc"] - 4, 1.0), (t["knocked"], 0.9), (t["rolled"] - 8, 0.35), (t["stop"] - 4, 0.2), (t["stop"] + 4, 0.0)],
            desc="3a-arc / 3b-cab / 3c-roll: engine heard inside the cab, dropping to idle when he is knocked out; the truck coasts"))
    add(Bed("truck_gravel_roll", S["cliff"] - 8, t["stop"] + 8, lambda n, r, t0: L.tyres_gravel(n, r, 1.0), -33, 8, 10,
            auto=[(S["cliff"] - 8, 0.0), (S["cliff"], 1.0), (t["rolled"], 0.8), (t["stop"] - 8, 0.3), (t["stop"], 0.0)],
            desc="3c-roll: the driverless truck creeping over gravel toward the edge, tyres crunching (slows to a stop)"))
    add(Bed("truck_idle_can", S["can"] - 4, S["chase"] + 8, lambda n, r, t0: L.engine("idle", n, r), -41, 12, 12,
            desc="5b: the old pickup ticking over, idle, beside the open door"))
    add(Bed("truck_chase_out", S["chase"] - 4, t["thunder7"] - 1000 if False else S["chase"] + 74, lambda n, r, t0: L.engine("drive", n, r, 1.03), -24, 12, 12,
            auto=[(S["chase"], 1.0), (S["chase"] + 62, 1.0), (S["chase"] + 74, 0.0)],
            desc="6a-wide: the pickup racing along the mountain road with the cloud overhead"))
    cabA = S["chase"] + 60
    add(Bed("truck_chase_cab", cabA, S["out"] + 16, lambda n, r, t0: lp(L.engine("drive", n, r, 1.03), 700, 2) * 1.6, -25, 10, 10,
            auto=[(cabA, 0.0), (cabA + 10, 1.0), (S["out"] - 6, 0.8), (S["out"] + 4, 0.3), (S["out"] + 16, 0.0)],
            desc="6a-cab: engine inside the cab; he brakes and slows to a stop"))
    add(Bed("truck_idle_out", S["out"] - 8, S["out"] + 30, lambda n, r, t0: L.engine("idle", n, r), -34, 8, 8,
            auto=[(S["out"] - 8, 0.0), (S["out"], 1.0), (S["out"] + 22, 0.9), (S["out"] + 30, 0.0)],
            desc="6b: the engine idling as he gets out, cut off at the door"))
    # ---- indoor tones, people
    add(Bed("room_office", o - 6, S["can"] + 6, lambda n, r, t0: L.room_tone(n, r, 600) * 0.7 + st(O.bulb_hum(n, r)) * 0.5, -42, 12, 12, room="room", send=0.15,
            desc="5a: the quiet station office: room tone + the desk lamp's bulb hum"))
    add(Bed("murmur_lot", S["coworkers"] - 4, S["coworkers"] + 44, lambda n, r, t0: L.people_murmur(n, r, 1.0), -31, 12, 14,
            auto=[(S["coworkers"] - 4, 0.9), (t["thunder7"] + 2, 1.0), (t["thunder7"] + 14, 0.35), (t["afraid"] - 6, 0.12), (S["coworkers"] + 44, 0.0)],
            desc="7a: the coworkers chatting; the murmur falls away after the thunder, then stops"))
    add(Bed("room_home", S["coworkers"] + 76, S["trail"] + 4, lambda n, r, t0: L.room_tone(n, r, 520) * 0.8, -43, 12, 10, room="room", send=0.15,
            desc="7b: the quiet house at storm time: room tone"))
    add(Bed("museum_hum", S["hats"] - 6, S["name"] + 30, lambda n, r, t0: L.museum_hum(n, r), -37, 20, 40, room="room", send=0.2,
            desc="10b: the museum display case: air handling, case light hum, a quiet room"))
    # ---- fire
    add(Bed("hair_fire_office", t["fire5"] - 2, t["slap5"] + 1, lambda n, r, t0: L.hair_fire(n, r, 1.0), -28, 3, 2,
            auto=[(t["fire5"], 0.4), (t["fire5"] + 8, 1.0), (t["slap5"], 1.0)],
            desc="5a: his hair crackling and burning under the hat (the burning-hair recording) until the wet towel slaps it out"))
    add(Bed("hair_fire_1973", t["fire6"] - 2, t["pour"] + 3, lambda n, r, t0: L.hair_fire(n, r, 1.0), -28, 4, 3,
            auto=[(t["fire6"], 0.5), (t["fire6"] + 10, 1.0), (t["pour"] - 4, 1.0), (t["pour"], 0.8)],
            desc="6b-6c: the hair burning again; cut by the water"))
    return bd


# ================================================================ cue helpers
def steps(f0, f1, fn, per, lvl, p=0.0, desc="", seed=0, w0=1.0, w1=1.0, lpf=None, jitter=1, pan_to=None, bus="main", room=None, send=0.0, run=True, dist=None):
    """footsteps every `per` frames on [f0, f1)"""
    C = []
    fs = list(np.arange(f0, f1, per))
    for k, f in enumerate(fs):
        f = int(round(f + (k % 2) * jitter))
        w = w0 + (w1 - w0) * k / max(1, len(fs) - 1)
        rs = seed * 1000 + 31 * k
        pp = p if pan_to is None else p + (pan_to - p) * k / max(1, len(fs) - 1)

        def gen(rs=rs, w=w):
            r = rng(rs)
            x = fn(r, w, run)
            return x, 0.0
        C.append(Cue(f, "step", f"{desc}: step {k + 1}/{len(fs)}", gen, lvl + 1.5 * (w - 1.0) * 4, p=pp + (0.08 if k % 2 else -0.08), lpf=lpf, bus=bus, room=room, send=send))
    return C


def strike_cue(frame, name, desc, lvl, kind="close", rate=1.0, dur=6.0, seed=0, dt=0.0, p=0.0, bus="hits", room=None, send=0.0, **kw):
    def gen():
        return L.strike(rng(seed), kind, rate, dur, **kw)
    return Cue(frame, name, desc, gen, lvl, p=p, bus=bus, dt=dt, room=room, send=send, cap=-7.0)


def roll_cue(frame, desc, lvl, off=3.0, dur=7.0, rate=1.0, lpf=900.0, seed=0, p=0.0, dt=0.0, room="valley", send=0.15):
    return Cue(frame, "thunder_roll", desc, lambda: L.thunder_roll(rng(seed), off, dur, rate, lpf), lvl, p=p, dt=dt, room=room, send=send)


# ================================================================ cues
def cues():
    S, t, o = SEG, TT, SEG["office"]
    C = []
    add = C.append
    # -------------------------------------------------------------- 1 the hook: the storm over the valley, the first bolts
    add(strike_cue(t["hookFar"], "far_bolt", "1a: a far bolt in the valley (the flash first, the roll a second later)", -29, "mid", 0.95, 7.0, 101, dt=0.9, lpf=2200, crack_g=0.0, low=0.1, p=0.35))
    add(strike_cue(t["hookBig"], "big_bolt", "1a: the big bolt on 'fifteen' - one thick fork across the valley (crack, boom, long roll)", -20, "mid", 1.0, 8.0, 102, dt=0.45, crack_g=0.35, low=0.25, p=-0.25,
                   room="valley", send=0.2))
    add(roll_cue(S["oneMan"] - 20, "1a: a distant roll after the big bolt", -33, 7.5, 6.0, 0.9, 700, 103, p=0.3))
    add(Cue(S["oneMan"] + 14, "cloth", "1b: the ranger looks up at the sky (jacket cloth)", g0(lambda: G.rcloth(rng(104), 0.5)), -37, p=0.1))
    add(strike_cue(t["hookHit"], "hit_hook", "1b: the bolt hits the ranger on 'seven' (close crack, boom, rumble)", -14, "close", 1.0, 5.0, 105, crack_g=0.7, layer=0.3, low=0.3, room="valley", send=0.1))
    add(Cue(t["hookHit"] + 2, "ear_ring", "1b: a faint ringing in the ears after the hit", g0(lambda: _ring(rng(106), 2.2)), -43, p=0.0))
    add(Cue(t["hookHit"] + 3, "sparks", "1b: sparks jump off his hat and the smoke starts", lambda: L.sparks(rng(107), 1.5, 0.9), -29, p=0.05))
    add(Cue(t["hookHit"] + 12, "hat_smoke", "1b: smoke hissing out from under the scorched hat", lambda: L.smoke(rng(108), 2.4, 1.0), -33, p=0.05))
    # -------------------------------------------------------------- 2 1942: the fire tower
    add(Cue(S["tower"], "year", "1942 title appears (soft paper flip)", g0(lambda: lp(G.rpaper(rng(110), "flip", 0.8), 6000, 1)), -37))
    C += steps(S["tower"] + 2, t["win"] - 6, L.wood_step, 9, -28, p=-0.1, desc="2a-run: he runs up the top flight of the wooden fire-tower stairs", seed=21, w0=1.0, w1=0.9)
    add(Cue(t["win"] - 9, "cabin_door", "2a: he bangs in at the cabin door", lambda: (G.rdoor_open(rng(111), 0.9, 0.9), 0.0), -29, p=0.05))
    add(Cue(t["win"] + 6, "cloth", "2a-win: he leans on the sill, jacket rustle", g0(lambda: G.rcloth(rng(112), 0.5)), -37, p=0.1))
    add(strike_cue(t["farWin"], "far_bolt", "2a-win: a far flash over the ridge, the thunder a moment later", -27, "mid", 1.0, 7.0, 113, dt=0.8, lpf=2400, crack_g=0.0, low=0.15, p=-0.3))
    add(Cue(t["farWin"] + 6, "creak", "2a-win: the old cabin timbers creak in the wind", g0(lambda: L.creak(rng(114), 0.5)), -35, p=0.15))
    add(roll_cue(S["towerHit"] - 40, "2a-win: distant roll while the camera rises to the bare roof", -31, 9.5, 6.0, 1.0, 900, 115, p=-0.2))
    add(strike_cue(t["towerHit"], "hit_tower", "2b: the bolt hits the roof peak - a close crack, boom and a long rumble", -12, "close", 0.97, 6.5, 116, crack_g=0.8, layer=0.25, low=0.35, room="sky", send=0.15))
    add(Cue(t["towerHit"] + 1, "sparks_cab", "2b: sparks jump round the cabin, fizzing off the metal", lambda: L.sparks(rng(117), 1.8, 1.0, 90), -26, p=0.0, room="room", send=0.1))
    add(Cue(t["towerHit"] + 3, "ear_ring", "2b: ringing", g0(lambda: _ring(rng(118), 2.0)), -44))
    add(Cue(t["run0"] + 4, "cabin_door", "2b: he flings the cabin door open and runs out", lambda: (G.rdoor_open(rng(119), 0.85, 1.0), 0.0), -26, p=0.1))
    C += steps(t["run0"] + 10, S["ground"] - 1, L.wood_step, 7, -27, p=0.1, desc="2b: running down the wooden stairs", seed=22, w0=1.1, w1=1.1)
    C += steps(S["ground"] + 3, S["ground"] + 10, L.wood_step, 7, -28, p=0.1, desc="2c: the last wooden steps", seed=23)
    C += steps(S["ground"] + 14, t["hit1"] - 2, L.grass_step, 8, -27, p=0.15, desc="2c: running on the wet grass toward us", seed=24, w0=0.9, w1=1.1)
    add(strike_cue(t["hit1"], "hit1", "2c: HIT 1 - the bolt hits him (close crack, boom, rumble); the first of seven", -12, "close", 1.0, 6.0, 120, crack_g=0.9, layer=0.2, low=0.3, room="valley", send=0.12))
    add(Cue(t["hit1"] + 2, "ear_ring", "2c: ringing", g0(lambda: _ring(rng(121), 2.4)), -42))
    add(Cue(t["hit1"] + 4, "boot_sizzle", "2c: his boot sizzles and smokes", lambda: L.sparks(rng(122), 1.4, 0.8, 50), -30, p=0.1))
    add(Cue(t["hit1"] + 12, "boot_smoke", "2c: smoke hissing from the hole in his boot (camera drops to the shoe)", lambda: L.smoke(rng(123), 3.4, 1.0), -32, p=0.05))
    add(roll_cue(t["hit1"] + 36, "2c: the rumble rolls off over the mountains", -31, 12.5, 6.5, 0.95, 800, 124, p=0.3))
    # -------------------------------------------------------------- 3 1969: the truck, the tree, the cliff
    add(Cue(S["road"], "year", "1969 title appears", g0(lambda: lp(G.rpaper(rng(130), "flip", 0.8), 6000, 1)), -37))
    add(roll_cue(S["road"] + 20, "3a: thunder rolling over the road", -31, 3.0, 6.0, 1.0, 1000, 131, p=-0.3))
    add(strike_cue(t["tree"], "hit_tree", "3a-tree: the bolt splits the tree by the road (crack, boom, splintering)", -12, "close", 1.03, 6.0, 132, crack_g=0.9, layer=0.3, low=0.25, p=0.2, room="valley", send=0.15))
    add(Cue(t["tree"] + 3, "wood_split", "3a-tree: the oak cracking and splintering", lambda: (_split(rng(133)), 0.0), -27, p=0.25))
    add(strike_cue(t["arc"], "hit2", "3a-arc: HIT 2 - the arc leaps from the tree in through the open window", -12, "close", 0.92, 6.0, 134, crack_g=1.0, layer=0.3, low=0.35, room="room", send=0.2))
    add(Cue(t["arc"] - 1, "arc_zap", "3a-arc: the electric arc snapping across the cab", lambda: L.zap(rng(135), 0.55, 1.0), -22, bus="hits", room="room", send=0.15))
    add(Cue(t["arc"] + 4, "sparks_cab", "3a-arc: sparks fizzing off the dash and the wheel", lambda: L.sparks(rng(136), 1.5, 1.0, 80), -27, room="room", send=0.12))
    add(Cue(t["arc"] + 2, "ear_ring", "3a-arc: ringing", g0(lambda: _ring(rng(137), 2.6)), -42))
    add(Cue(t["brows"], "brow_burn", "3b-cab: his eyebrows singe off in a puff of smoke (fizz and a soft hiss)", lambda: L.smoke(rng(138), 1.6, 1.0, 4800), -30, p=-0.1, room="room", send=0.1))
    add(Cue(t["brows"] + 2, "brow_fizz", "3b-cab: the last sparks on his face", lambda: L.sparks(rng(139), 0.8, 0.8, 90), -32, p=-0.1))
    add(Cue(t["knocked"], "head_thump", "3b-cab: his head drops onto the steering wheel (a dull knock)", lambda: L.head_thump(rng(140), 1.0), -25, p=0.0, room="room", send=0.12))
    add(Cue(t["knocked"] + 14, "creak", "3b-cab: the seat springs creak as the truck slows", g0(lambda: L.creak(rng(141), 0.5)), -34, p=0.1))
    add(Cue(S["cliff"] + 6, "creak", "3c-roll: the empty truck rocks on its springs on the gravel", g0(lambda: L.creak(rng(142), 0.5, which=2)), -34, p=-0.15))
    add(Cue(t["stop"] - 6, "pebbles_fall", "3c-edge: pebbles slide off the lip of the cliff and clatter down", lambda: _pebbles(), -27, p=0.2, room="valley", send=0.25))
    add(Cue(t["stop"], "brake_settle", "3c-edge: the truck settles on its springs at the edge", g0(lambda: L.creak(rng(143), 0.55, which=3)), -33, p=0.0))
    add(Cue(t["wake"], "gasp", "3c-edge: he wakes with a sharp breath", g0(lambda: G.breath(rng(144), "inhale", 0.6)), -34, p=0.0, room="room", send=0.1))
    add(roll_cue(t["wake"] + 6, "3c-edge: the storm rolls on beyond the cliff", -31, 5.0, 6.0, 1.0, 900, 145, p=0.3))
    # -------------------------------------------------------------- 4 1970: the sunny yard
    add(Cue(S["yard"], "year", "1970 title appears", g0(lambda: lp(G.rpaper(rng(150), "flip", 0.8), 6000, 1)), -37))
    add(Cue(t["yard"] - 22, "far_thunder", "4: a low, far rumble from the dark clouds coming (sunny yard still)", lambda: L.thunder_roll(rng(151), 3.0, 4.0, 1.0, 500, 1.5, 0.6), -36, p=0.4))
    add(strike_cue(t["yard"], "hit3", "4: HIT 3 - the bolt hits the pole transformer in the yard: close crack, boom, rumble", -11, "close", 1.04, 6.5, 152, crack_g=1.0, layer=0.35, low=0.4, room="street", send=0.12))
    add(Cue(t["yard"], "transformer_pop", "4: the transformer pops and arcs (recording: electric pop, spark crackle)", lambda: _transformer_pop(), -17, p=-0.2, bus="hits", room="street", send=0.12))
    add(Cue(t["yard"] + 1, "sparks_transformer", "4: sparks shower off the transformer and jump to his shoulder", lambda: L.sparks(rng(153), 2.0, 1.0, 120), -25, p=-0.15))
    add(Cue(t["yard"] + 1, "zap_shoulder", "4: the arc zaps into his shoulder", lambda: L.zap(rng(154), 0.35, 0.9, 1.1), -26, p=0.1, bus="hits"))
    add(Cue(t["yard"] + 3, "ear_ring", "4: ringing", g0(lambda: _ring(rng(155), 2.8)), -41))
    add(Cue(t["yard"] + 10, "smoke_transformer", "4: the transformer smoking and fizzling", lambda: L.smoke(rng(156), 3.2, 1.0, 3200), -33, p=-0.2))
    add(Cue(t["yard"] + 12, "hat_smoke", "4: smoke from under his hat", lambda: L.smoke(rng(157), 1.8, 0.9), -35, p=0.1))
    add(roll_cue(t["yard"] + 44, "4: the storm rolling in over the yard", -30, 3.5, 7.0, 1.0, 1000, 158, p=0.2))
    # -------------------------------------------------------------- 5a 1972: indoors
    add(Cue(S["office"], "year", "1972 title appears", g0(lambda: lp(G.rpaper(rng(160), "flip", 0.8), 6000, 1)), -37))
    add(roll_cue(S["office"] + 8, "5a: thunder rolling over the station, heard indoors", -33, 3.0, 5.0, 1.0, 500, 161, p=-0.3, room="room", send=0.15))
    add(Cue(S["office"] + 26, "pen_write", "5a: he writes in the logbook (pen scratch, paper)", g0(lambda: G.rpaper(rng(162), "flip", 0.35)), -40, p=0.1))
    add(strike_cue(t["officeFlash"], "bolt_outside", "5a: a bolt outside the window - a hard muffled crack through the wall, the window rattling", -17, "mid", 0.98, 5.0, 163, dt=0.12,
                   lpf=2600, crack_g=0.0, low=0.3, layer=0.2, room="room", send=0.2, p=-0.2))
    add(Cue(t["officeFlash"] + 3, "window_rattle", "5a: the window glass rattles in its frame", lambda: (G.rglass_shatter(rng(164), 0.12), 0.0) if False else (_window_rattle(rng(164)), 0.0), -33, p=-0.3, room="room", send=0.1))
    add(Cue(t["spark0"], "wire_spark", "5a: a spark runs along the wiring to the lamp (fast crackle)", lambda: L.sparks(rng(165), 0.6, 0.7, 260), -29, p=-0.3, room="room", send=0.1))
    add(Cue(t["officeJump"], "hit4_zap", "5a: HIT 4 - the lamp fizzes and the spark jumps to his head (a sharp zap)", lambda: L.zap(rng(166), 0.45, 1.0, 1.1), -17, bus="hits", p=0.0, room="room", send=0.2))
    add(Cue(t["officeJump"], "hit4_thump", "5a: HIT 4 - a short muffled boom under the zap", lambda: L.strike(rng(167), "close", 1.12, 3.0, lpf=1500, crack_g=0.0, low=0.2), -22, bus="hits", p=0.0, room="room", send=0.2))
    add(Cue(t["officeJump"] + 1, "lamp_fizz", "5a: the lamp bulb fizzing and flickering", lambda: L.sparks(rng(168), 1.2, 0.7, 70), -33, p=-0.15))
    add(Cue(t["officeJump"] + 3, "ear_ring", "5a: ringing", g0(lambda: _ring(rng(169), 2.0)), -43))
    add(Cue(t["smoke5"], "hat_smoke", "5a: smoke curling out from under his hat", lambda: L.smoke(rng(170), 2.4, 1.0), -33, p=0.05, room="room", send=0.1))
    add(Cue(t["sniff"], "chair", "5a: he jerks back in the chair (springs, wood)", g0(lambda: G.chair_creak(rng(171), 0.7)), -33, p=0.1, room="room", send=0.1))
    add(Cue(t["fire5"] - 4, "hair_ignite", "5a: the hair catches (a soft whoomph and crackle)", g0(lambda: O.fire_flare(rng(172), 0.8, 0.9)), -27, p=0.0, room="room", send=0.1))
    add(Cue(t["fire5"] + 2, "chair_scrape", "5a: the chair scrapes as he leaps up in a panic", g0(lambda: _chair_scrape(rng(173))), -30, p=0.15, room="room", send=0.12))
    add(Cue(t["grab5"], "towel_grab", "5a: he grabs the towel off the basin (cloth, water)", g0(lambda: G.rcloth(rng(174), 0.9)), -31, p=0.2))
    add(Cue(t["slap5"], "towel_slap", "5a: the wet towel slaps onto his head", lambda: L.towel_slap(rng(175), 1.0), -24, p=0.0, room="room", send=0.12))
    add(Cue(t["slap5"], "steam_hiss", "5a: steam hisses off his head", lambda: L.steam(rng(176), 1.5, 1.0), -27, p=-0.1, room="room", send=0.1))
    add(Cue(t["slap5"] + 2, "steam_hiss", "5a: a second hiss of steam", lambda: L.steam(rng(177), 1.1, 0.8), -30, p=0.12))
    add(Cue(t["slap5"] + 5, "water_drips", "5a: water drips off the towel and onto the desk", g0(lambda: _drips(rng(178))), -37, p=0.1, room="room", send=0.1))
    # -------------------------------------------------------------- 5b: the can
    add(Cue(S["can"] + 8, "cloth", "5b: he steadies himself at the truck door (cloth)", g0(lambda: G.rcloth(rng(180), 0.6)), -37, p=0.1))
    add(Cue(t["canSet"], "can_set", "5b: he sets the red can of water on the truck seat (a dull tin thump)", lambda: L.can_set(rng(181), 1.0), -25, p=0.0))
    add(Cue(t["canSet"] + 2, "can_slosh", "5b: the water sloshes in the can (a real pour clip + slap)", lambda: _slosh(), -28, p=0.0))
    add(Cue(t["touch"], "hair_touch", "5b: he touches the singed hair (a dry crackle of singed strands)", lambda: (lp(L.sparks(rng(182), 0.5, 0.5, 40)[0], 5000, 1), 0.0), -39, p=0.2))
    add(Cue(t["touch"] + 26, "cloth", "5b: a firm nod to himself (jacket)", g0(lambda: G.rcloth(rng(183), 0.5)), -39, p=0.1))
    # -------------------------------------------------------------- 6 1973: the chase, the strike, the water
    add(Cue(S["chase"], "year", "1973 title appears", g0(lambda: lp(G.rpaper(rng(190), "flip", 0.8), 6000, 1)), -37))
    add(roll_cue(S["chase"] + 12, "6a: a low rumble from the one dark cloud over the truck", -31, 7.8, 8.0, 1.0, 700, 191, p=0.2))
    add(roll_cue(S["chase"] + 70, "6a-cab: the cloud grumbles closer", -30, 3.2, 7.0, 0.95, 600, 192, p=-0.2))
    add(Cue(S["chase"] + 30, "cloth", "6a: he looks back over his shoulder (cloth)", g0(lambda: G.rcloth(rng(193), 0.6)), -38, p=-0.1))
    add(Cue(S["out"] - 4, "brake", "6a-cab: the tyres settle and the truck slows to a stop (gravel crunch)", lambda: (L.tyres_gravel(ns(1.0), rng(194), 1.0), 0.0), -30, p=0.0))
    add(Cue(S["out"] + 1, "door_open", "6b: the truck door swings open", lambda: (G.rdoor_open(rng(195), 0.8, 1.0), 0.0), -26, p=0.2))
    C += steps(S["out"] + 12, t["hit5"] - 8, L.gravel_step, 13, -28, p=0.1, desc="6b: his boots on the gravel as he walks away from the truck", seed=61, w0=0.9, w1=1.0, run=False)
    add(Cue(S["out"] + 16, "engine_off", "6b: the engine shudders off", g0(lambda: _engine_off(rng(196))), -33, p=0.0))
    add(roll_cue(t["hit5"] - 28, "6b: a deep rumble building over his head", -29, 7.8, 5.0, 0.9, 500, 197, p=0.0, dt=0.0))
    add(strike_cue(t["hit5"], "hit5", "6b: HIT 5 - the cloud drops its bolt right on him (the loudest so far: crack, boom, long rumble)", -9, "close", 0.9, 7.0, 198, crack_g=1.1, layer=0.45,
                   low=0.5, room="valley", send=0.15))
    add(Cue(t["hit5"] + 1, "sparks", "6b: sparks burst off his hat", lambda: L.sparks(rng(199), 1.8, 1.0, 110), -26, p=0.05))
    add(Cue(t["hit5"] + 3, "ear_ring", "6b: ringing", g0(lambda: _ring(rng(200), 3.0)), -41))
    add(Cue(t["hit5"] + 8, "hat_smoke", "6b: smoke from under the hat", lambda: L.smoke(rng(201), 2.4, 1.0), -33, p=0.05))
    add(Cue(t["fire6"] - 3, "hair_ignite", "6b: the hair catches fire (whoomph, crackle)", g0(lambda: O.fire_flare(rng(202), 0.9, 1.0)), -26, p=0.0))
    add(Cue(t["crawl"], "crawl_start", "6c: he drops and crawls back over the gravel (hands and knees crunching)", lambda: _crawl(ns(1.8)), -25, p=-0.1, cap=-12.0))
    add(Cue(t["reach"] + 2, "door_hand", "6c: his hand slaps the truck door frame / seat", g0(lambda: G.rcloth(rng(203), 0.7, "belt")), -33, p=0.2))
    add(Cue(t["grab6"], "can_grab", "6c: he grabs the can (metal handle, a clank of water inside)", lambda: L.can_set(rng(204), 0.8), -26, p=0.0))
    add(Cue(t["grab6"] + 1, "can_slosh", "6c: the water sloshes", lambda: L.slosh(rng(205), 1.2), -29, p=0.0))
    add(Cue(t["pour"], "water_pour", "6c: he pours the water over his burning head (a real water pour, splashing)", lambda: _pour(), -20, p=0.0, room="valley", send=0.08))
    add(Cue(t["pour"] + 1, "steam_hiss", "6c: steam hisses up off his hair", lambda: L.steam(rng(206), 2.0, 1.1), -24, p=0.0))
    add(Cue(t["pour"] + 20, "water_drips", "6c: water dripping off him onto the gravel", g0(lambda: _drips(rng(207))), -35, p=0.05))
    add(Cue(t["relief"], "breath", "6c: a long, shaky breath of relief", g0(lambda: G.breath(rng(208), "exhale", 0.8)), -34, p=0.0))
    add(roll_cue(t["hit5"] + 40, "6b: the thunder rolls away over the ridge", -28, 12.0, 7.5, 0.92, 900, 209, p=-0.3))
    # -------------------------------------------------------------- 7 after: the lot, the house
    C += steps(t["afraid"] - 6, t["afraid"] + 30, L.gravel_step, 10, -36, p=-0.4, desc="7a: the coworkers shuffle back and away on the gravel", seed=71, w0=0.7, w1=0.6, run=False, pan_to=0.5)
    add(strike_cue(t["thunder7"], "far_bolt7", "7a: far lightning and its thunder over the lot - the chatter stops", -24, "mid", 1.0, 7.5, 210, dt=0.75, lpf=2800, crack_g=0.0, low=0.2, p=0.3))
    add(Cue(t["afraid"], "cloth", "7a: coats shifting as they step back", g0(lambda: G.rcloth(rng(211), 0.5)), -39, p=-0.3))
    add(Cue(t["flash7"] - 6, "room_thunder", "7b: a flash at the living-room window - the thunder a moment later, muffled", lambda: L.thunder_roll(rng(212), 1.4, 6.0, 1.0, 700, 0.15), -26, p=-0.3, room="room", send=0.25))
    add(strike_cue(t["flash7"], "bolt_window", "7b: a close bolt outside the window - the house shudders", -17, "mid", 0.95, 5.0, 213, dt=0.3, lpf=2200, crack_g=0.0, low=0.3, room="room", send=0.25, p=-0.3))
    add(Cue(t["flash7"] + 4, "family_flinch", "7b: the family flinches (cloth, a small gasp of breath, the sofa)", g0(lambda: G.rcloth(rng(214), 1.0)), -33, p=0.2))
    add(Cue(t["flash7"] + 8, "gasps", "7b: the kids' small gasps", g0(lambda: G.crowd_gasp(rng(215), 3, 0.1, 0.35)), -37, p=0.2, room="room", send=0.1))
    add(Cue(t["sat"], "chair", "7b: he sits on the kitchen chair, alone (wood creak and settle)", lambda: (_chair_sit(rng(216)), 0.0), -30, p=0.4, room="room", send=0.12))
    add(Cue(t["sat"] + 10, "creak", "7b: the chair creaks as he slumps", g0(lambda: L.creak(rng(217), 0.5, which=1)), -37, p=0.4))
    # -------------------------------------------------------------- 8 1976: the trail
    add(Cue(S["trail"], "year", "1976 title appears", g0(lambda: lp(G.rpaper(rng(220), "flip", 0.8), 6000, 1)), -37))
    add(roll_cue(S["trail"] + 6, "8: a low roll through the forest", -32, 14.0, 6.0, 1.0, 800, 221, p=0.3))
    C += steps(S["trail"] + 6, t["hit6"] - 8, L.gravel_step, 15, -37, p=-0.1, desc="8: his boots on the forest trail", seed=81, w0=0.8, w1=0.8, run=False)
    add(strike_cue(t["hit6"], "hit6", "8: HIT 6 - the trail strike (wide shot, so a little further off but heavy: crack, boom, rumble)", -10, "close", 0.88, 6.5, 222, crack_g=0.8, layer=0.55, low=0.45,
                   room="valley", send=0.25, lpf=None))
    add(Cue(t["hit6"] + 1, "sparks", "8: sparks and smoke off his hat", lambda: L.sparks(rng(223), 1.6, 0.9, 100), -28, p=0.1))
    add(Cue(t["hit6"] + 3, "ear_ring", "8: ringing", g0(lambda: _ring(rng(224), 2.6)), -42))
    add(Cue(t["hit6"] + 8, "hat_smoke", "8: smoke curls off the hat", lambda: L.smoke(rng(225), 2.2, 1.0), -35, p=0.1))
    # -------------------------------------------------------------- 9 1977: the pond and the bear
    add(Cue(S["pond"], "year", "1977 title appears", g0(lambda: lp(G.rpaper(rng(230), "flip", 0.8), 6000, 1)), -37))
    add(Cue(t["pond"] + 2, "trout_splash", "9a: the trout flaps and splashes off the water on his line (the fishing recording)", lambda: _reel_splash(), -29, p=-0.2))
    add(Cue(t["pond"] + 10, "reel", "9a: his fishing reel ticking as he winds the line (the fishing recording)", lambda: _reel(t["hit7"] - t["pond"] - 14), -31, p=0.15))
    add(strike_cue(t["hit7"], "hit7", "9a: HIT 7 - the seventh bolt, the strongest, on top of his hat (layered crack, boom, rumble that rolls away before the bear)", -7, "close", 0.85, 6.5, 231,
                   crack_g=1.2, layer=0.6, low=0.6, room="valley", send=0.25))
    add(Cue(t["hit7"] + 1, "sparks", "9a: sparks and smoke off his hat", lambda: L.sparks(rng(232), 1.8, 1.0, 120), -26, p=0.05))
    add(Cue(t["hit7"] + 3, "ear_ring", "9a: ringing", g0(lambda: _ring(rng(233), 3.0)), -40))
    add(Cue(t["hit7"] + 8, "hat_smoke", "9a: the hat smoking", lambda: L.smoke(rng(234), 2.8, 1.0), -33, p=0.05))
    add(Cue(t["hit7"] + 12, "rod_drop", "9a: the rod droops and the line swings, the trout dripping (a few drips)", g0(lambda: _drips(rng(235))), -37, p=-0.1))
    bs = t["bear"]
    C += steps(bs + 2, t["steal"] - 3, _bear_step, 17, -29, p=0.5, desc="9b: the black bear's heavy paws coming through the leaves", seed=91, w0=1.0, w1=1.0, run=False, pan_to=0.1)
    add(Cue(bs + 6, "bear_snuff", "9b: the bear sniffs and snuffles (recording)", lambda: _bear_snuff(), -33, p=0.4))
    add(Cue(t["steal"], "bear_huff", "9b: the bear huffs as it takes the trout off the line (recording: a deep nasal huff)", lambda: _bear_huff(), -23, p=0.05))
    add(Cue(t["steal"] + 3, "fish_flop", "9b: the trout slaps and flops free of the line (a wet slap)", lambda: (L.slosh(rng(236), 1.0, 0.4)[0] + 0.0, 0.0), -33, p=0.05))
    C += steps(t["steal"] + 10, S["storm"], _bear_step, 18, -33, p=0.1, desc="9b: the bear plods away with its prize", seed=92, w0=0.9, w1=0.7, run=False, pan_to=-0.6)
    # -------------------------------------------------------------- 10 the storm, the case
    add(roll_cue(S["storm"] + 4, "10a: a roll rising over the mountains at sunset", -31, 8.0, 7.0, 1.0, 900, 240, p=0.3))
    add(strike_cue(t["bolt10"], "big_far_bolt", "10a: the one huge bolt far away over the mountains: a hard crack arriving late, a deep boom, a long rumble", -15, "mid", 0.96, 9.0, 241, dt=0.7, crack_g=0.25,
                   low=0.4, room="sky", send=0.3, p=-0.1))
    add(roll_cue(S["hats"] - 20, "10a: the last rumbles rolling off", -34, 14.0, 6.0, 0.9, 700, 242, p=-0.2))
    add(Cue(S["hats"] + 10, "case_tick", "10b: a tiny tick of the display-case lamp", g0(lambda: G.tick(rng(243), 2600, 0.5, 0.02)), -46, p=0.1, room="room", send=0.3))
    add(roll_cue(S["hats"] + 30, "10b: a faint thunder rolling outside the museum walls", -43, 18.0, 5.0, 0.8, 350, 244, p=0.0, room="room", send=0.3))
    # -------------------------------------------------------------- 11 the name
    r0, lr0, lr1, ls0, ls1, ck = t["rv_r0"], t["rv_lock_r0"], t["rv_lock_r1"], t["rv_lock_s0"], t["rv_lock_s1"], t["rv_click"]
    add(Cue(r0, "decrypt_boot", "11: the encrypted name boots up (soft glitch burst)", g0(lambda: G.glitch_burst(rng(250), 0.3, 0.7, 1700)), -24, bus="hits", room="sky", send=0.15))
    add(Cue(r0 + 2, "decrypt_chatter", "11: scrambled characters cycling, thinning out as the letters lock",
            g0(lambda: G.decrypt_chatter(rng(251), fr(ls1 - r0 - 2) + 0.03, 30, 10)), -28, bus="hits", room="sky", send=0.1))
    penta = [440.0, 493.88, 554.37, 659.25, 739.99, 880.0, 987.77, 1108.73, 1318.51, 1479.98, 1760.0]
    locks = [int(round(lr0 + k * (lr1 - lr0) / 2)) for k in range(3)] + [int(round(ls0 + k * (ls1 - ls0) / 7)) for k in range(8)]
    for k, f in enumerate(locks):
        add(Cue(f, "letter_lock", f"11: letter {k + 1}/11 locks in ({'ROY' if k < 3 else 'SULLIVAN'}; tick + ping, rising)", g0(lambda k=k: G.letter_lock(rng(260 + k), penta[min(k, 10)])),
                -28 + 0.3 * k, p=-0.4 + 0.08 * k, bus="hits", room="sky", send=0.15))
    add(Cue(ck, "padlock_click", "11: the padlock clicks open (shackle snap, spring ring)", lambda: G.padlock_click(rng(280)), -14, bus="hits", room="sky", send=0.15))
    add(Cue(ck, "low_hit_name", "11: a warm low hit under ROY SULLIVAN", g0(lambda: G.low_hit(rng(281), 46.25, 0.8, 2.8)), -20, bus="hits", room="sky", send=0.2))
    d0, d1 = t["rv_date0"], t["rv_date1"]
    add(Cue(d0, "date_chatter", "11: 1912-1983 decrypts under the name (softer chatter)", g0(lambda: G.decrypt_chatter(rng(282), fr(d1 - d0) + 0.05, 26, 12, 2000, 6000)), -30, bus="hits"))
    for i in range(9):
        f = int(math.floor(d0 + 2 + (i * (d1 - d0 - 2)) / 8 + 0.5))
        add(Cue(f, "date_lock", f"11: date digit {i + 1}/9 locks", g0(lambda i=i: G.tick(rng(290 + i), 2600 + 120 * i, 0.8, 0.025)), -33, bus="hits"))
    add(Cue(t["rv_card0"], "photo_slide", "11: the real photograph slides in as a print and settles (swish + a paper set down)", g0(lambda: Y.photo_slide(rng(300), fr(28))), -22, p=0.0, room="sky", send=0.1))
    add(Cue(t["rv_sweep0"], "photo_shimmer", "11: the light sweep across the print (very soft glass shimmer)", g0(lambda: G.shimmer(rng(301), 1.0)), -32, room="sky", send=0.3))
    add(Cue(t["rv_card0"] + 40, "far_thunder_end", "11: the storm, far and fading, behind the photograph", lambda: L.thunder_roll(rng(302), 20.0, 6.0, 0.85, 450, 1.5, 0.6), -38, p=0.0, room="sky", send=0.3))
    cues_ = [c for c in C if c.kind != "mute"] + [c for c in ()]
    O_year = Cue(t["hookBig"], "year", "1a: '1 in 15,000' fades in (soft paper flip)", g0(lambda: lp(G.rpaper(rng(310), "flip", 0.8), 6000, 1)), -37)
    cues_.append(O_year)
    cues_ += [c for c in () if False]
    return cues_


# ================================================================ small private generators used above
def _ring(r, dur):
    n = ns(dur)
    t_ = np.arange(n) / SR
    y = (np.sin(2 * np.pi * 4300 * t_) * 0.6 + np.sin(2 * np.pi * 6100 * t_ + 1) * 0.25) * np.exp(-t_ / (dur * 0.35)) * np.clip(t_ / 0.05, 0, 1)
    return fades(st(y * 0.6), 0.02, 0.5)


def _split(r):
    """a tree trunk splitting: a wooden crack + splintering (Kenney wood impacts + synth shards)"""
    a = G.real(f"impactWood_heavy_{int(r.integers(0, 5)):03d}", 0.8)
    b = G.real(f"impactWood_medium_{int(r.integers(0, 5)):03d}", 0.7)
    n = ns(1.2)
    sh = G.texture(n, r, 70 * np.exp(-np.arange(n) / SR / 0.35), [G.grain(r, 0.02, 1200, 6000, 0.004) for _ in range(5)], sigma=0.7) * 0.4
    y = G.lay((a, 1.0, 0.0), (b, 0.6, 0.05), (sh, 0.6, 0.02))
    return fades(Y.widen(y, r, 8, 0.8) if hasattr(Y, "widen") else st(y), 0.0, 0.2)


def _window_rattle(r):
    n = ns(0.9)
    y = np.zeros(n)
    tm = 0.0
    while tm < 0.7:
        g = G.real(f"impactGlass_light_{int(r.integers(0, 5)):03d}", r.uniform(1.0, 1.3))
        if g is not None:
            G.put1(y, lp(g, 3500, 1) * r.uniform(0.15, 0.4) * np.exp(-tm / 0.4), tm)
        tm += r.uniform(0.04, 0.11)
    return st(fades(y, 0.002, 0.2))


def _chair_scrape(r):
    a = G.real("creak2", 1.3)
    b = G.real(f"impactWood_light_{int(r.integers(0, 5)):03d}", 0.9)
    y = G.lay((a, 0.5, 0.0), (b, 0.7, 0.18))
    return fades(y, 0.002, 0.08)


def _chair_sit(r):
    a = G.real(f"impactWood_medium_{int(r.integers(0, 5)):03d}", 0.7)
    b = G.real("creak1", 0.9)
    c = G.real(f"impactSoft_heavy_{int(r.integers(0, 5)):03d}", 0.9)
    y = G.lay((c, 0.5, 0.0), (a, 0.4, 0.02), (b, 0.55, 0.12))
    return fades(y, 0.002, 0.1)


def _drips(r):
    n = ns(1.4)
    y = np.zeros(n)
    tm = 0.05
    k = 0
    while tm < 1.2:
        d = ns(0.09)
        tk = np.arange(d) / SR
        f0 = r.uniform(900, 1700)
        b = np.sin(2 * np.pi * f0 * (1 + 2.0 * tk) * tk) * np.exp(-tk / 0.012) * 0.6 + hp(r.standard_normal(d), 2500, 1) * np.exp(-tk / 0.004) * 0.3
        G.put1(y, b * np.exp(-k * 0.2), tm)
        tm += r.uniform(0.12, 0.28) * (1 + 0.2 * k)
        k += 1
    return st(fades(y, 0.001, 0.05))


def _pebbles():
    x = L.R("pebbles_cliff")
    if x is None:
        return st(G.rcloth(rng(1), 0.3)), 0.0
    y = L.crop(x, 0.7, 4.3, 0.02, 0.4)
    return y, 0.35


def _transformer_pop():
    x = L.R("transformer_pop")
    if x is None:
        return L.zap(rng(5), 0.6, 1.0)
    a = 5.0 - 0.01
    seg = x[:, ns(a - 0.1): ns(a + 4.5)]
    return fades(seg, 0.001, 0.8), 0.1


def _slosh():
    x = L.R("water_pour")
    r = rng(7)
    s, _ = L.slosh(r, 1.0, 0.5)
    if x is None:
        return s, 0.0
    seg = lp(x[:, ns(0.3): ns(1.0)], 5000, 1)
    n = max(seg.shape[1], s.shape[1])
    y = np.zeros((2, n))
    y[:, :seg.shape[1]] += seg * 0.5
    y[:, :s.shape[1]] += s * 0.9
    return fades(y, 0.002, 0.15), 0.0


def _pour():
    x = L.R("water_pour")
    if x is None:
        return L.steam(rng(8), 1.5, 1.0)
    seg = x[:, ns(0.25): ns(4.0)]
    return fades(seg, 0.003, 0.6), 0.15


def _crawl(n):
    x = L.R("crawl_gravel")
    if x is None:
        return st(L.gravel_step(rng(9))), 0.0
    return fades(x[:, ns(0.5): ns(0.5) + n], 0.01, 0.3), 0.05


def _reel_splash():
    x = L.R("fishing_reel_splash")
    if x is None:
        return L.slosh(rng(10), 1.0, 0.5)
    return fades(x[:, ns(6.55): ns(8.3)], 0.002, 0.5), 0.17


def _reel(frames):
    x = L.R("fishing_reel_splash")
    dur = max(0.8, frames / FPS)
    if x is None:
        return st(G.tick(rng(11), 2800, 0.5, 0.02)), 0.0
    seg = L.flat(x[:, ns(0.7): ns(5.9)], 0.4, 0.5)
    k = ns(dur)
    seg = np.tile(seg, (1, 1 + k // seg.shape[1]))[:, :k]
    return fades(seg, 0.1, 0.1), 0.0


def _bear_step(r, w=1.0, run=False):
    """a heavy paw on leaves / earth: a slowed Kenney grass step with a low thud"""
    i = int(r.integers(0, 5))
    a = G.real(f"footstep_grass_{i:03d}", 0.62 + 0.06 * r.uniform())
    b = G.real(f"impactSoft_heavy_{int(r.integers(0, 5)):03d}", 0.75)
    y = G.lay((a, 1.0, 0.0), (b, 0.45, 0.0))
    return fades(lp(y, 3200, 1) * w, 0.001, 0.12)


def _bear_snuff():
    x = L.R("bear")
    if x is None:
        return st(G.breath(rng(12), "exhale", 0.4)), 0.0
    return L.crop(x, 2.2, 4.4, 0.02, 0.3), 0.0


def _bear_huff():
    x = L.R("bear")
    if x is None:
        return st(G.breath(rng(13), "exhale", 0.9)), 0.0
    return L.crop(x, 8.45, 9.9, 0.01, 0.35), 0.33


def _engine_off(r):
    n = ns(1.0)
    t_ = np.arange(n) / SR
    y = lp(colored_noise(n, r), 300, 2) * np.exp(-t_ / 0.25) + np.sin(2 * np.pi * 38 * (1 - 0.6 * t_) * t_) * np.exp(-t_ / 0.2) * 0.5
    tk = G.real("metalClick", 0.8)
    if tk is not None:
        G.put1(y, tk * 0.15, 0.35)
    return st(fades(y, 0.01, 0.2))


def colored_noise(n, r):
    from dsp import colored
    return colored(n, r, 1.2)


# ================================================================ render
def source_hash():
    h = hashlib.sha1()
    for f in ("sfx_lightning.py", "sfx_lightning_gen.py", "sfx_yama_gen.py", "sfx_mona_gen.py", "sfx_onoda_gen.py", "dsp.py", "beats_lightning.py"):
        h.update(open(os.path.join(HERE, f), "rb").read())
    h.update(open(beats_lightning.CACHE, "rb").read())
    d = G.ELEVEN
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


def hit_dip():
    """the world ducks under each hit on the hero (a short gasp of silence that recovers over ~1.2 s) - beds only"""
    g = np.ones(N)
    tm = np.arange(N) / SR
    for f, depth in zip(HITS, (0.5, 0.5, 0.55, 0.45, 0.6, 0.6, 0.7)):
        d = tm - f / FPS
        m = d >= -0.01
        env = np.where(d < 0.05, np.clip((d + 0.01) / 0.06, 0, 1), np.exp(-(d - 0.05) / 0.75))
        g *= 1 - depth * np.where(m, env, 0.0)
    return g


def render(v_ref, log=print, vmom=None, vmask=None):
    """Returns ({'main', 'hits'} stereo buses, cue list)."""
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
            x *= curve(kf(bd.auto))[None, :]
        bus["main"] += x
        if bd.room and bd.send:
            sends[bd.room] += bd.send * x
        c = Cue(bd.a, f"bed_{bd.name}", f"{bd.desc} (frames {bd.a}-{bd.b})", None, bd.lvl, room=bd.room, send=bd.send, kind="bed")
        c.measured = bd.lvl
        BL.append(c)
        log(f"  bed {bd.name} {bd.a}-{bd.b}")
    bus["main"] *= hit_dip()[None, :]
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
        if pk > cap:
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
                    req = TRIM_REQ[c.bus] if c.req is None else c.req
                    need = req - worst
                    if need > 0:
                        tr = -min(need, TRIM_CAP[c.bus] if c.trim_max is None else c.trim_max)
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
    import mix_lightning
    from dsp import write_wav
    v = st(mix_lightning.voice_for_mix())
    buses, C = render(integrated(v), print)
    os.makedirs(AUD, exist_ok=True)
    write_wav(os.path.join(AUD, "sfx.wav"), buses["main"] + buses["hits"])
    for c in sorted(C, key=lambda c: c.t):
        print(f"{c.t:7.3f}  {c.frame:5d}  {c.name:<16} {c.lvl:+4.0f} {c.trim:+5.1f}  {c.desc}")
    print(f"wrote {os.path.join(AUD, 'sfx.wav')} (dry, before ducking; run mix_lightning.py for the mix)")


if __name__ == "__main__":
    main()
