# Video 04 "Struck Seven Times" final mix (copied from mix_yama.py): voice (gentle peak leveller + gain, timing untouched) +
# SFX (sfx_lightning.py: ElevenLabs + Kenney recordings for the key actions, synthesized beds; two buses ducked under speech)
# + original music (music_lightning.py: a low pulse and strings that grow with each strike, a drop to near-silence before
# the bear, soft piano from "They say lightning never strikes..." to the end with a warm resolve on the name unlock and the
# photo; sidechain-ducked under the voice). Safety net: SFX and then music dip wherever a spoken word would be less than
# PROTECT_LU above them in the speech band. Master to -14 LUFS integrated, own 4x-oversampled look-ahead limiter
# (<= -1.2 dBTP), exactly the video length (TOTAL frames of timeline.ts), 48 kHz / stereo / 24-bit.
#
# REBUILD AFTER THE VISUALS CHANGE (one command; re-reads the edit's frames - SEG / W word anchors + the shot files' exported
# beats - re-renders what changed, mixes and writes every output):
#     cd <ROOT>/GlitchHistory && source tools/env.sh && python tools/audio/mix_lightning.py --dump
#   (without --dump the cached beats.json is used when no source file is newer; --fresh ignores the render caches;
#    optional trims: --music-db 0 --music-duck 6 --sfx-db 0 --target -14)
# Outputs: videos/04-lightning/audio/{mix,sfx,music}.wav (sfx / music = dry, before ducking), stems/{voice,sfx,music}.wav
# (ducked, at mix gain), cues.txt (time, sound, shot), levels.png, beats.json, _cache/.
import argparse
import json
import os
import subprocess
import sys
import time
import zlib
import numpy as np
from scipy import ndimage, signal
from dsp import SR, ns, st, dbg, bp, read_wav, write_wav, integrated, momentary, short_term, lra, true_peak, fades
import beats_lightning

BT = beats_lightning.Beats(force="--dump" in sys.argv)
B = BT.B
FPS = beats_lightning.FPS
N = ns(BT.DUR)
DUR = BT.DUR
VID = beats_lightning.VID
AUD = os.path.join(VID, "audio")
STEMS = os.path.join(AUD, "stems")
CACHE = os.path.join(AUD, "_cache")
VOICE = beats_lightning.VOICE                         # videos/04-lightning/voice/voice.wav (the voice the render plays)

TARGET_LUFS = -14.0
CEIL_DBTP = -1.3
SFX_DUCK = {"main": (3.5, 5.0), "hits": (1.0, 2.0)}
MUSIC_DUCK, MUSIC_PRES_DB = 6.0, 3.0
VOICE_COMP = dict(ratio=3.0, pct=85.0, att=0.003, rel=0.14, knee=6.0)   # gentle peak leveller on the voice (spares the master limiter)
PROTECT_LU, PROTECT_MAX = 7.0, 9.0     # v2: a little over the 6 LU target so every word clears it
SPEECH_BAND = (250.0, 5000.0)
_S = BT.SEG
SCENES = [("1 hook", 0, _S["tower"]), ("2 1942 tower", _S["tower"], _S["road"]), ("3 1969 truck", _S["road"], _S["yard"]), ("4 1970 yard", _S["yard"], _S["office"]),
          ("5 1972 office+can", _S["office"], _S["chase"]), ("6 1973 chase", _S["chase"], _S["coworkers"]), ("7 after", _S["coworkers"], _S["trail"]),
          ("8 trail", _S["trail"], _S["pond"]), ("9 pond+bear", _S["pond"], _S["storm"]), ("10 storm+case", _S["storm"], _S["name"]), ("11 name", _S["name"], BT.TOTAL)]
SHOTS = [(s, a, b) for s, a, b, _x in BT.shots]


def log(*a):
    print(f"[{time.strftime('%H:%M:%S')}]", *a, flush=True)


# ================================================================ voice + sidechain key
def read_any(path):
    try:
        return read_wav(path)
    except Exception:  # noqa  (WAVE_FORMAT_EXTENSIBLE / float)
        from scipy.io import wavfile
        sr, x = wavfile.read(path)
        if x.dtype.kind == "i":
            x = x.astype(np.float64) / float(np.iinfo(x.dtype).max + 1)
        elif x.dtype.kind == "u":
            x = (x.astype(np.float64) - 128) / 128.0
        else:
            x = x.astype(np.float64)
        return (x[None, :] if x.ndim == 1 else x.T), sr


def load_voice():
    x, sr = read_any(VOICE)
    assert sr == SR, sr
    v = x.mean(0)
    out = np.zeros(N)
    out[: min(N, len(v))] = v[:N]
    return out


def voice_leveler(v, ratio=3.0, pct=85.0, att=0.003, rel=0.14, knee=6.0):
    """soft-knee peak compressor for the voice alone: only the loudest syllable peaks (above the `pct` percentile of
    the 4 ms peak envelope on voiced parts) are pulled down by 1 - 1/ratio; makeup restores the integrated loudness.
    Returns (voice, gain reduction dB curve)."""
    hop = ns(0.002)
    pk = ndimage.maximum_filter1d(np.abs(v), ns(0.004))[::hop]
    db = 20 * np.log10(pk + 1e-9)
    voiced = db > db.max() - 40
    thr = np.percentile(db[voiced], pct)
    o = db - thr
    over = np.where(o <= -knee / 2, 0.0, np.where(o >= knee / 2, o, (o + knee / 2) ** 2 / (2 * knee)))
    target = -over * (1 - 1 / ratio)
    ka, kr = 1 - np.exp(-0.002 / att), 1 - np.exp(-0.002 / rel)
    g, out = 0.0, np.empty_like(target)
    for i, x in enumerate(target):
        g += (x - g) * (ka if x < g else kr)
        out[i] = g
    look = 2                                          # 4 ms look-ahead
    out = np.concatenate([out[look:], np.full(look, out[-1])])
    gd = np.interp(np.arange(len(v)), np.arange(len(out)) * hop, out)
    y = v * dbg(gd)
    I0, I1 = integrated(st(v)), integrated(st(y))
    return y * dbg(I0 - I1), gd


def voice_activity(v, att=0.012, rel=0.32, hold=0.09, look=0.025, knee=12.0, below=30.0):
    hop = ns(0.005)
    pw = ndimage.uniform_filter1d(v ** 2, ns(0.02))[::hop]
    db = 10 * np.log10(pw + 1e-12)
    ref = np.percentile(db[db > -80], 95)
    a = np.clip((db - (ref - below)) / knee, 0, 1)
    a = ndimage.maximum_filter1d(a, int(hold / 0.005) * 2 + 1)
    ka, kr = 1 - np.exp(-0.005 / att), 1 - np.exp(-0.005 / rel)
    e, out = 0.0, np.empty_like(a)
    for i, x in enumerate(a):
        e += (x - e) * (ka if x > e else kr)
        out[i] = e
    sh = int(look / 0.005)
    out = np.concatenate([out[sh:], np.full(sh, out[-1])])
    return np.interp(np.arange(N), np.arange(len(out)) * hop, out)


def duck(x, act, broad_db, pres_db, f0=2200.0, oct_w=0.95, nper=2048):
    x = st(x)
    hop = nper // 4
    f, t, Z = signal.stft(x.astype(np.float32), fs=SR, window="hann", nperseg=nper, noverlap=nper - hop, boundary="zeros", padded=True)
    a = np.interp(t, np.arange(N) / SR, act).astype(np.float32)
    band = np.exp(-0.5 * (np.log2(np.maximum(f, 20) / f0) / oct_w) ** 2).astype(np.float32)
    g = 10 ** (-(broad_db + pres_db * band[:, None]) * a[None, :] / 20)
    _, y = signal.istft(Z * g[None, :, :], fs=SR, window="hann", nperseg=nper, noverlap=nper - hop, boundary=True)
    y = y[:, :N].astype(np.float64)
    if y.shape[1] < N:
        y = np.pad(y, ((0, 0), (0, N - y.shape[1])))
    return y


def sband(x):
    return bp(x, *SPEECH_BAND, 2)


def protect(bed, Mvb, vmask, fixed=None, req=PROTECT_LU, mx=PROTECT_MAX, passes=3):
    total = np.zeros(len(Mvb))
    fx = 0.0 if fixed is None else fixed
    for _ in range(passes):
        Mb = momentary(sband(fx + bed * dbg(np.interp(np.arange(N), np.arange(len(total)) * ns(0.01) + ns(0.2), total))[None, :]))
        need = np.where(vmask & (Mb > -70), req - (Mvb - Mb[: len(Mvb)]), 0.0)
        if need.max() <= 0.05:
            break
        total = np.maximum(total - np.clip(need, 0, None), -mx)
    d = ndimage.minimum_filter1d(total, 41)
    d = ndimage.uniform_filter1d(d, 7)
    g = np.interp(np.arange(N), np.arange(len(d)) * ns(0.01) + ns(0.2), d)
    return bed * dbg(g)[None, :], g


def word_margins(v, bed, words, vI):
    Mv, Mb = momentary(sband(v)), momentary(sband(bed))
    Mf = momentary(v)
    tc = np.arange(len(Mv)) * 0.01 + 0.2
    out = []
    for w in words:
        k = (tc >= float(w["start"])) & (tc <= float(w["end"])) & (Mf > vI - 12) & (Mb > -70)
        if k.any():
            out.append((float(np.min(Mv[k] - Mb[k])), w["w"], float(w["start"])))
    return sorted(out)


# ================================================================ limiter
def limiter(x, ceil_db=CEIL_DBTP, look=0.003, rel=0.08):
    c = dbg(ceil_db)
    n = x.shape[1]
    up = np.abs(signal.resample_poly(x, 4, 1, axis=-1)).max(0)
    pk = np.pad(up, (0, max(0, 4 * n - len(up))))[: 4 * n].reshape(n, 4).max(1)
    gr = np.minimum(1.0, c / np.maximum(pk, 1e-12))
    La = max(1, ns(look))
    g1 = ndimage.minimum_filter1d(gr, 2 * La + 1, mode="nearest")
    g2 = g1.copy()
    idx = np.flatnonzero(g1 < 1.0)
    if len(idx):
        kr = 1 - np.exp(-1 / (rel * SR))
        gap = ns(rel * 8)
        brk = np.flatnonzero(np.diff(idx) > gap)
        starts = np.concatenate([[idx[0]], idx[brk + 1]])
        ends = np.concatenate([idx[brk], [idx[-1]]])
        for a, b_ in zip(starts, ends):
            e = min(n, b_ + gap)
            seg = g1[a:e]
            out = np.empty(len(seg))
            g = 1.0
            for k in range(len(seg)):
                g = min(seg[k], g + (1 - g) * kr)
                out[k] = g
            g2[a:e] = out
    g3 = np.minimum(ndimage.uniform_filter1d(g2, 2 * La + 1, mode="nearest"), 1.0)
    return x * g3[None, :], g3


# ================================================================ measuring
def lufs(x):
    v = integrated(x)
    return v if np.isfinite(v) else -99.0


def scene_table(v, s, m, words, spans=None):
    """per span: integrated voice / sfx / music / bed, speech-window margins (full band and speech band)"""
    bed = s + m
    Mv, Mb = momentary(v), momentary(bed)
    Mvs, Mbs = momentary(sband(v)), momentary(sband(bed))
    tc = np.arange(len(Mv)) * 0.01 + 0.2
    speak = np.zeros(len(tc), bool)
    for w in words:
        speak |= (tc >= float(w["start"]) + 0.03) & (tc <= float(w["end"]) - 0.03)
    speak &= Mv > lufs(v) - 10
    rows = []
    for name, a, b in (spans or SCENES):
        ta, tb = a / FPS, b / FPS
        seg = slice(ns(ta), ns(tb))
        k = speak & (tc >= ta) & (tc < tb) & (Mb > -70)
        ks = k & (Mbs > -70)
        q = lambda arr, sel, p: float(np.percentile(arr[sel], p)) if sel.sum() > 5 else float("nan")
        rows.append(dict(name=name, a=a, b=b, voice=lufs(v[:, seg]), sfx=lufs(s[:, seg]), music=lufs(m[:, seg]), bed=lufs(bed[:, seg]),
                         med=q(Mv - Mb, k, 50), p10=q(Mv - Mb, k, 10), sp10=q(Mvs - Mbs, ks, 10),
                         smin=float(np.min((Mvs - Mbs)[ks])) if ks.sum() > 5 else float("nan")))
    return rows


def ffmpeg_report(path):
    out = {}
    try:
        r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-af", "ebur128=peak=true", "-f", "null", "-"],
                           capture_output=True, text=True, timeout=300)
        txt = r.stderr
        i = txt.rfind("Summary:")
        lines = []
        for line in txt[i:].splitlines():
            if line.strip():
                lines.append(line.rstrip())
            if line.strip().startswith("Peak:"):
                break
        out["ebur128"] = "\n".join(lines)
    except Exception as e:  # noqa
        out["error"] = f"ffmpeg check failed: {e}"
    return out


def png_plot(path, curves, W=1800, H=520, lo=-60.0, hi=-5.0):
    """no-matplotlib fallback: 1 s loudness curves drawn straight into a PNG (x = 0..video length, y = lo..hi LUFS,
    grid every 10 LU; dark verticals = world cuts, light = shots)"""
    import struct
    import zlib as zl
    from dsp import _blocks
    img = np.full((H, W, 3), 255, np.uint8)
    X_ = lambda tsec: np.clip((np.asarray(tsec) / DUR * (W - 1)).astype(int), 0, W - 1)
    Y_ = lambda L: np.clip(((hi - np.asarray(L)) / (hi - lo) * (H - 1)).astype(int), 0, H - 1)
    for L in range(int(lo), int(hi) + 1, 10):
        img[Y_(L), :] = (225, 225, 225)
    for sid, a, b in SHOTS:
        img[:, X_(a / FPS)] = (220, 220, 235)
    for name, a, b in SCENES:
        img[:, X_(a / FPS)] = (90, 90, 90)
    for x, col in curves:
        L, _ = _blocks(x, 1.0, 0.02)
        t = np.arange(len(L)) * 0.02 + 0.5
        xs = np.arange(W)
        yv = Y_(np.interp(xs / (W - 1) * DUR, t, np.maximum(L, lo)))
        for i in range(W - 1):
            a_, b_ = sorted((yv[i], yv[i + 1]))
            img[a_:b_ + 2, i:i + 2] = col
    raw = b"".join(b"\x00" + img[r].tobytes() for r in range(H))
    ck = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zl.crc32(t + d) & 0xFFFFFFFF)
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n" + ck(b"IHDR", struct.pack(">IIBBBBB", W, H, 8, 2, 0, 0, 0)) + ck(b"IDAT", zl.compress(raw, 9)) + ck(b"IEND", b""))
    return True


def voice_for_mix():
    """the voice exactly as it goes into the mix (after the leveller)"""
    return voice_leveler(load_voice(), **VOICE_COMP)[0]


def plot_levels(path, v, s, m, y):
    """listen-proxy: short-term loudness (1 s window) of the stems + the mix over the video, scenes and shots marked"""
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
    except Exception:  # noqa
        return png_plot(path, [(y, (150, 150, 150)), (v, (31, 119, 180)), (s, (214, 39, 40)), (m, (44, 160, 44))])

    def stl(x):
        L, _ = __import__("dsp")._blocks(x, 1.0, 0.05)
        return np.arange(len(L)) * 0.05 + 0.5, np.maximum(L, -60)
    fig, ax = plt.subplots(figsize=(18, 5), dpi=90)
    for x, lab, col in ((y, "mix", "#222222"), (v, "voice", "#1f77b4"), (s, "sfx", "#d62728"), (m, "music", "#2ca02c")):
        t, L = stl(x)
        ax.plot(t, L, lw=1.1 if lab != "mix" else 0.8, label=lab, color=col, alpha=0.9 if lab != "mix" else 0.5)
    for sid, a, b in SHOTS:
        ax.axvline(a / FPS, color="#bbbbbb", lw=0.5)
    for name, a, b in SCENES:
        ax.axvline(a / FPS, color="#555555", lw=1.2)
        ax.text(a / FPS + 0.2, -57, name, fontsize=8)
    ax.set_xlim(0, DUR)
    ax.set_ylim(-60, -5)
    ax.set_xlabel("s")
    ax.set_ylabel("LUFS (1 s)")
    ax.legend(loc="upper right", ncol=4)
    ax.grid(alpha=0.2)
    fig.tight_layout()
    fig.savefig(path)
    plt.close(fig)
    return True


# ================================================================ cached renders
def cached(name, mod, key_extra, build, fresh):
    os.makedirs(CACHE, exist_ok=True)
    key = f"{name}_{mod.source_hash()}_{key_extra}"
    cp = os.path.join(CACHE, key + ".npz")
    if os.path.exists(cp) and not fresh:
        z = np.load(cp, allow_pickle=False)
        meta = json.load(open(os.path.join(CACHE, key + ".json"), encoding="utf-8"))
        log(f"{name} cache hit {key}")
        return {k: z[k].astype(np.float64) for k in z.files}, meta
    arrs, meta = build()
    for f in os.listdir(CACHE):
        if f.startswith(name + "_"):
            os.remove(os.path.join(CACHE, f))
    np.savez(cp, **{k: v.astype(np.float32) for k, v in arrs.items()})
    json.dump(meta, open(os.path.join(CACHE, key + ".json"), "w", encoding="utf-8"))
    return arrs, meta


# ================================================================ main
def main():
    ap = argparse.ArgumentParser(description="Video 04 Struck Seven Times mix: voice + SFX + music")
    ap.add_argument("--music-db", type=float, default=0.0, help="global music trim (dB)")
    ap.add_argument("--music-duck", type=float, default=MUSIC_DUCK, help="music dip while the voice speaks (dB)")
    ap.add_argument("--sfx-db", type=float, default=0.0, help="global SFX trim (dB)")
    ap.add_argument("--target", type=float, default=TARGET_LUFS)
    ap.add_argument("--fresh", action="store_true", help="ignore the caches")
    ap.add_argument("--dump", action="store_true", help="re-dump the beats from the edit first")
    a = ap.parse_args()
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:  # noqa
        pass
    import sfx_lightning
    import music_lightning
    t0 = time.time()
    os.makedirs(STEMS, exist_ok=True)
    log(f"video {BT.TOTAL} frames = {DUR:.3f} s, {len(BT.words)} words; voice {VOICE}")
    v0 = load_voice()
    v1, vgr = voice_leveler(v0, **VOICE_COMP)
    v = st(v1)
    v_ref = integrated(v)
    log(f"voice {v_ref:.2f} LUFS (as stereo), TP {true_peak(st(v0)):.2f} -> {true_peak(v):.2f} dBTP after the leveller "
        f"(max GR {-vgr.min():.1f} dB, > 1 dB on {(vgr < -1).mean() * 100:.1f} % of samples)")
    act = voice_activity(v1)
    Mv = momentary(v)
    tc = np.arange(len(Mv)) * 0.01 + 0.2
    vmask = np.zeros(len(Mv), bool)
    for w in BT.words:
        vmask |= (tc >= float(w["start"])) & (tc <= float(w["end"]))
    vmask &= Mv > v_ref - 12
    Mvb = momentary(sband(v))
    vs = os.stat(VOICE)
    vkey = f"{zlib.crc32(f'{vs.st_size}|{int(vs.st_mtime)}|{v_ref:.3f}'.encode()):08x}"

    def build_sfx():
        buses, C = sfx_lightning.render(v_ref, log, Mvb, vmask)
        meta = [dict(t=c.t, frame=c.frame, name=c.name, desc=c.desc, lvl=c.lvl, trim=c.trim, kind=c.kind, bus=c.bus) for c in C]
        return buses, meta

    def build_music():
        mm, parts = music_lightning.render(v_ref, log)
        meta = [dict(name=p.name, f0=p.f0, f1=p.f1, level=p.level, mode=p.mode, desc=p.desc) for p in parts]
        return {"music": mm}, meta

    buses, cue_meta = cached("sfx", sfx_lightning, vkey, build_sfx, a.fresh)
    marr, part_meta = cached("music", music_lightning, vkey, build_music, a.fresh)
    s_dry = (buses["main"] + buses["hits"]) * dbg(a.sfx_db)
    m_dry = marr["music"] * dbg(a.music_db)
    write_wav(os.path.join(AUD, "sfx.wav"), s_dry)
    write_wav(os.path.join(AUD, "music.wav"), m_dry)
    s = sum(duck(buses[k], act, *SFX_DUCK[k]) for k in buses) * dbg(a.sfx_db)
    m = duck(m_dry, act, a.music_duck, MUSIC_PRES_DB)
    log(f"sfx {lufs(s_dry):.2f} LUFS dry -> {lufs(s):.2f} ducked; music {lufs(m_dry):.2f} dry -> {lufs(m):.2f} ducked")

    s, gp = protect(s, Mvb, vmask)
    m, gpm = protect(m, Mvb, vmask, fixed=s, mx=PROTECT_MAX + 4)
    log(f"protect: sfx dips {(gp < -0.5).mean() * 100:.1f} % (max {-gp.min():.1f} dB), music dips {(gpm < -0.5).mean() * 100:.1f} % (max {-gpm.min():.1f} dB)")

    mix0 = v + s + m
    G = a.target - lufs(mix0)
    for it in range(6):
        y, g3 = limiter(mix0 * dbg(G))
        L = lufs(y)
        log(f"master iter {it}: gain {G:+.2f} dB -> {L:.2f} LUFS, TP {true_peak(y):.2f} dBTP, max GR {-20 * np.log10(g3.min()):.2f} dB")
        if abs(L - a.target) < 0.02:
            break
        G += a.target - L
    y = fades(y, 0.002, 0.004)
    gv, gs, gm = v * dbg(G), s * dbg(G), m * dbg(G)
    write_wav(os.path.join(AUD, "mix.wav"), y)
    write_wav(os.path.join(STEMS, "voice.wav"), gv)
    write_wav(os.path.join(STEMS, "sfx.wav"), gs)
    write_wav(os.path.join(STEMS, "music.wav"), gm)
    log("wrote mix.wav, sfx.wav, music.wav, stems/{voice,sfx,music}.wav")

    I_, TP, LRA = lufs(y), true_peak(y), lra(y)
    grdb = -20 * np.log10(g3)
    tail = float(np.abs(y[:, -ns(0.05):]).max())
    head = float(np.abs(y[:, :ns(0.01)]).max())
    S_ = dict(I=I_, TP=TP, LRA=LRA, Mmax=float(np.max(momentary(y))), Smax=float(np.max(short_term(y))), G=G, gr_max=float(grdb.max()),
              gr_pct=float((grdb > 0.1).mean() * 100), voice=lufs(gv), sfx=lufs(gs), music=lufs(gm), tail=tail, head=head,
              mono=lufs(st(y.mean(0))) - I_, protect_sfx=float((gp < -0.5).mean() * 100), protect_music=float((gpm < -0.5).mean() * 100))
    rows = scene_table(gv, gs, gm, BT.words)
    shots = scene_table(gv, gs, gm, BT.words, SHOTS)
    wm = word_margins(gv, gs + gm, BT.words, S_["voice"])
    S_["words_min"], S_["words_under"], S_["words_n"] = wm[0][0], sum(1 for x in wm if x[0] < PROTECT_LU - 0.5), len(wm)
    S_["words_p10"] = float(np.percentile([x[0] for x in wm], 10))
    # the background is never empty: 1 s loudness of sfx + music over the video (quietest stretches)
    from dsp import _blocks
    Lb, _ = _blocks(gs + gm, 1.0, 0.1)
    tb = np.arange(len(Lb)) * 0.1 + 0.5
    order = np.argsort(Lb)
    S_["bed_floor"] = [(float(tb[i]), float(Lb[i])) for i in order[:400:40]]
    S_["bed_min"] = float(Lb.min())
    ff = ffmpeg_report(os.path.join(AUD, "mix.wav"))
    png = os.path.join(AUD, "levels.png")
    plotted = plot_levels(png, gv, gs, gm, y)
    log(f"MIX: I {I_:.2f} LUFS, TP {TP:.2f} dBTP, LRA {LRA:.1f} LU; voice {S_['voice']:.1f}, sfx {S_['sfx']:.1f}, music {S_['music']:.1f}; "
        f"tail after black {20 * np.log10(tail + 1e-12):.0f} dBFS; tightest words: " + ", ".join(f"{w} {t:.2f}s {d:.1f}" for d, w, t in wm[:5]))
    for r in rows:
        log(f"{r['name']:<16} voice {r['voice']:6.1f} sfx {r['sfx']:6.1f} music {r['music']:6.1f}  speech median {r['med']:5.1f} p10 {r['p10']:5.1f}  band p10 {r['sp10']:5.1f} min {r['smin']:5.1f}")
    print(ff.get("ebur128", ff.get("error", "")))
    write_cues(cue_meta, part_meta, S_, rows, shots, ff, wm, a, plotted)
    log(f"done in {time.time() - t0:.0f} s")


def shot_of(frame):
    for sid, a_, b_, _x in BT.shots:
        if a_ <= frame < b_:
            return sid
    return "-"


def write_cues(cues, parts, S_, rows, shots, ff, wm, a, plotted):
    L = []
    w = L.append
    w('Glitch History video 04 "Struck Seven Times" (Roy Sullivan, hit by lightning seven times) - sound cue table')
    w("=" * 110)
    w("Generated by tools/audio/mix_lightning.py (do not edit by hand: change sfx_lightning.py / sfx_lightning_gen.py / music_lightning.py and re-run).")
    w("Key sounds are REAL RECORDINGS: ElevenLabs Sound Effects v3 clips made for this video (assets/sfx/elevenlabs/gh04_*.mp3: close + nearby lightning strike,")
    w("distant thunder, heavy forest rain, rain on a truck roof, old pickup, black bear, poured water, pebbles off a cliff, crawling on gravel, fishing reel + splash,")
    w("transformer buzz + pop, burning hair) + the earlier ElevenLabs loops (people murmur, cicadas, light rain) + Kenney CC0 (footsteps, doors, cloth, wood, metal,")
    w("paper). Beds (wind, birds, room tones, pond lap) and small details (spark crackle, smoke / steam hiss, slosh, the snap on top of a strike) are synthesized in")
    w("numpy / scipy (own code); the music is original synthesis. Voice = videos/04-lightning/voice/voice.wav through a gentle peak leveller + gain (timing untouched).")
    w("Lightning: each close strike = recorded crack + boom + rumble (+ a second recording layered, pitch / EQ varied, + a synthetic snap); the world ducks under each of")
    w("the seven hits on the hero and they grow (-12 .. -7 LU). Far bolts: the flash first, the muffled crack a second later.")
    w("Timing = beats_lightning.py: frames dumped from the TS edit itself (timeline.ts SEG / W word anchors, the Gh04 shot table, B2 (tower), B9 (pond), T5 (office),")
    w("ARC / TREE_HIT / YARD_STRIKE / OFFICE_STRIKE / OFFICE_JUMP, REVEAL_TIMES); a cue falls back to its word anchor when the edit does not export its beat.")
    w("")
    w("REBUILD:  cd <ROOT>/GlitchHistory && source tools/env.sh && python tools/audio/mix_lightning.py --dump   (--dump re-reads the edit; --fresh re-renders)")
    w("")
    w("LOUDNESS")
    w(f"  mix: integrated {S_['I']:.1f} LUFS, true peak {S_['TP']:.1f} dBTP, LRA {S_['LRA']:.1f} LU, max momentary {S_['Mmax']:.1f}, max short-term {S_['Smax']:.1f}")
    w(f"  stems at mix gain: voice {S_['voice']:.1f}, sfx {S_['sfx']:.1f}, music {S_['music']:.1f} LUFS; mix gain {S_['G']:+.2f} dB; limiter max GR {S_['gr_max']:.2f} dB "
      f"({S_['gr_pct']:.2f} % of samples); mono fold {S_['mono']:+.2f} dB")
    w(f"  voice on top: tightest word {S_['words_min']:.1f} LU above sfx+music in the speech band (400 ms); {S_['words_under']} of {S_['words_n']} words under "
      f"{PROTECT_LU - 0.5:.1f} LU; safety-net dips active sfx {S_['protect_sfx']:.1f} % / music {S_['protect_music']:.1f} % of the time")
    w(f"  voice margin, all {S_['words_n']} words (speech band 250-5000 Hz, 400 ms windows, voice minus sfx+music): min {S_['words_min']:.1f} LU, 10th percentile {S_['words_p10']:.1f} LU")
    w(f"  background never empty: quietest 1 s of sfx+music {S_['bed_min']:.1f} LUFS; samples of the quietest stretches: " + ", ".join(f"{t:.1f}s {L_:.1f}" for t, L_ in S_['bed_floor']))
    w(f"  ducking: sfx main -{SFX_DUCK['main'][0]} dB (+{SFX_DUCK['main'][1]} in the speech band), hits -{SFX_DUCK['hits'][0]} (+{SFX_DUCK['hits'][1]}); "
      f"music -{a.music_duck} dB (+{MUSIC_PRES_DB} speech band) while he speaks, back up in his pauses")
    w(f"  ends: the last 50 ms peak {20 * np.log10(S_['tail'] + 1e-12):.0f} dBFS (cosine tails over the photo hold) - no abrupt cut")
    w("  ffmpeg ebur128:")
    for line in ff.get("ebur128", ff.get("error", "")).splitlines():
        w("    " + line)
    w("")
    w("PER SCENE (LUFS at mix gain; margins = voice minus sfx+music on spoken-word windows, LU)")
    w(f"  {'scene':<17}{'frames':<11}{'voice':>7}{'sfx':>7}{'music':>7}{'med':>7}{'p10':>7}{'band p10':>10}{'band min':>10}")
    for r in rows:
        w(f"  {r['name']:<17}{r['a']:>4}-{r['b']:<6}{r['voice']:7.1f}{r['sfx']:7.1f}{r['music']:7.1f}{r['med']:7.1f}{r['p10']:7.1f}{r['sp10']:10.1f}{r['smin']:10.1f}")
    w("")
    w("PER SHOT")
    for r in shots:
        w(f"  {r['name']:<17}{r['a']:>4}-{r['b']:<6}{r['voice']:7.1f}{r['sfx']:7.1f}{r['music']:7.1f}{r['med']:7.1f}{r['p10']:7.1f}{r['sp10']:10.1f}{r['smin']:10.1f}")
    w("")
    w("  tightest words: " + ", ".join(f"'{wd}' {t:.2f}s {d:.1f}" for d, wd, t in wm[:8]))
    if plotted:
        w("  plot: audio/levels.png (1 s loudness of voice / sfx / music / mix, scenes + shots marked)")
    w("")
    w("MUSIC PARTS (original; level = LU vs the voice before ducking; int = integrated, mom = max momentary)")
    w(f"  {'time s':>13}  {'frames':<11} {'part':<16} {'level':>6}  what")
    for p in sorted(parts, key=lambda p: p["f0"]):
        w(f"  {p['f0'] / FPS:6.2f}-{p['f1'] / FPS:<6.2f}  {p['f0']:>4}-{p['f1']:<6} {p['name']:<16} {p['level']:+5.0f} {p['mode']:<3}  {p['desc']}")
    w("")
    w("AMBIENCE BEDS (level = integrated LU vs the voice; equal-power swaps on the cuts / crossfades)")
    w(f"  {'time s':>7}  {'frame':>5}  {'shot':<11} {'bed':<22} {'lvl':>4}  what")
    for c in sorted([c for c in cues if c["kind"] == "bed"], key=lambda c: c["frame"]):
        w(f"  {c['t']:7.3f}  {c['frame']:>5}  {shot_of(c['frame']):<11} {c['name'][4:]:<22} {c['lvl']:+4.0f}  {c['desc']}")
    w("")
    rl = [c for c in cues if c["kind"] == "real"]
    if rl:
        w("REAL RECORDINGS used (Kenney CC0: assets/sfx/kenney/impact-sounds + rpg-audio; ElevenLabs SFX v3: assets/sfx/elevenlabs; see assets/LICENSES.md)")
        names = rl[0]["desc"].split(", ")
        for i in range(0, len(names), 8):
            w("  " + ", ".join(names[i:i + 8]))
        w("")
    w(f"BEATS SOURCE: beats_lightning dump mode '{BT.mode}'" + ("" if BT.mode != "core" else " (the edit did not build: cues anchored to the words only)")
      + f"; modules read: {', '.join(BT.d.get('mods', [])) or '-'}")
    for e in BT.errors:
        w("  ! " + e[:200])
    w("")
    ev = sorted([c for c in cues if c["kind"] == "event"], key=lambda c: (c["t"], c["name"]))
    w(f"SFX CUES ({len(ev)}; time = sync point in s, frame = 30 fps; level = max momentary LU vs voice before ducking; trim = auto cut to keep the voice on top)")
    w(f"  {'#':>3} {'time s':>7} {'frame':>6}  {'shot':<11} {'sound':<18} {'level':>5} {'trim':>5} {'bus':<4}  what")
    for i, c in enumerate(ev):
        tr = "" if c["trim"] > -0.05 else f"{c['trim']:.1f}"
        w(f"  {i + 1:>3} {c['t']:7.3f} {c['t'] * FPS:6.1f}  {shot_of(int(round(c['t'] * FPS))):<11} {c['name']:<18} {c['lvl']:+5.0f} {tr:>5} {c['bus']:<4}  {c['desc']}")
    w("")
    w("SHOTS (Gh04 table: id, frames, crossfade in)")
    for sid, a_, b_, x_ in BT.shots:
        w(f"  {sid:<14} {a_:>5}-{b_:<5} xfade {x_}")
    w("")
    w("BEATS (beats_lightning.py, frames from the edit)")
    for k, v in sorted(B.items(), key=lambda kv: kv[1]):
        w(f"  {v:5d}  {v / FPS:7.3f}  {k}")
    open(os.path.join(AUD, "cues.txt"), "w", encoding="utf-8").write("\n".join(L) + "\n")


if __name__ == "__main__":
    main()
