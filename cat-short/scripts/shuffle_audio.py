"""The card game's sound, all synthesised (ours, free, no samples): (optional, --music) a hard 132 BPM phonk-leaning bed under the shuffle,
a card flick on every swap and a tap where it lands, flips, a ticking clock under the question, a chime on the reveal.
Every time comes from src/films/<film>/game.json, the same file the picture reads.

python scripts/shuffle_audio.py --film shuffle out/shuffle/v1.mp4 out/shuffle/v1_mix.mp4

Measured from the reference (teardowns/riddle-reel): the bed plays through the shuffle and stops for the question,
the clock ticks on the beat (~0.45 s), a notification-style chime lands on the reveal, master at -14 LUFS.
"""
import argparse
import json
import subprocess
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

SR = 48000
rng = np.random.default_rng(5)

ap = argparse.ArgumentParser()
ap.add_argument('--film', default='shuffle')
ap.add_argument('picture')
ap.add_argument('out')
ap.add_argument('--music', action='store_true', help='add the beat under the shuffle (off by default: the owner found it distracting)')
ap.add_argument('--chime', action='store_true', help='a ding on the reveal (off by default)')
a = ap.parse_args()
G = json.loads((Path('src/films') / a.film / 'game.json').read_text())
beat = 60 / G['bpm']
N = int(SR * (G['end'] + 0.2))


def env(n, k):
    return np.exp(-np.arange(n) / SR * k)


def bp(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], btype='band', fs=SR, output='sos'), x)


def place(buf, x, at, g=1.0):
    i = int(at * SR)
    if i < 0 or i >= len(buf):
        return
    j = min(len(buf), i + len(x))
    buf[i:j] += g * x[: j - i]


def midi(m):
    return 440 * 2 ** ((m - 69) / 12)


# ------------------------------------------------------------------ the bed
def kick():
    n = int(SR * 0.5)
    t = np.arange(n) / SR
    f = 44 + 150 * np.exp(-t * 35)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 6)
    click = bp(rng.standard_normal(n), 1500, 6000) * env(n, 300) * 0.4
    return np.tanh(2.2 * (body + click)) * 0.9


def clap():
    n = int(SR * 0.3)
    x = bp(rng.standard_normal(n), 900, 5000) * env(n, 22)
    for d in (0.008, 0.017):  # the three-slap attack of a clap
        k = int(d * SR)
        x[k:] += bp(rng.standard_normal(n - k), 900, 5000) * env(n - k, 60) * 0.6
    return x * 0.6


def hat(open_=False):
    n = int(SR * (0.16 if open_ else 0.04))
    x = sosfilt(butter(2, 8000, btype='high', fs=SR, output='sos'), rng.standard_normal(n))
    return x * env(n, 16 if open_ else 90) * 0.22


def bass(f, dur):
    n = int(SR * dur)
    t = np.arange(n) / SR
    x = np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t)
    a = np.minimum(1, t * 300) * np.minimum(1, (dur - t) * 40)
    return np.tanh(3.0 * x) * a * 0.42


def cowbell(f, dur=0.16):
    n = int(SR * dur)
    t = np.arange(n) / SR
    sq = lambda ff: np.sign(np.sin(2 * np.pi * ff * t))
    x = 0.5 * sq(f) + 0.5 * sq(f * 1.48)
    return bp(x, f * 0.8, f * 4) * env(n, 14) * 0.3


bed = np.zeros(N)
drums = np.zeros(N)
# D minor: Dm Bb Gm A, a bar each; the bass plays a driving eighth figure; an original cowbell hook over it
prog = [50, 46, 43, 45]
hook = [74, 0, 77, 74, 72, 0, 69, 72, 74, 0, 77, 79, 77, 74, 72, 69]  # sixteenths, 0 = rest
start_full = G['swaps'][0]['t']
stop = G['stop']
bars = int(stop / (4 * beat)) + 2
for b in range(bars):
    t0 = b * 4 * beat
    root = prog[b % 4]
    full = t0 + 0.01 >= start_full - 4 * beat * 0  # (the intro is the first beats: drums thin until the first swap)
    for q in range(4):
        tq = t0 + q * beat
        if tq >= stop:
            break
        intro = tq < start_full - 0.01
        if not intro:
            place(drums, kick(), tq)
            if q in (1, 3):
                place(drums, clap(), tq)
        for s in range(4):
            ts = tq + s * beat / 4
            if ts < stop:
                place(drums, hat(open_=(s == 2 and q == 3)), ts, 0.6 if s % 2 else 1.0)
        # bass eighths on the root (an octave jump on the last)
        for e in range(2):
            te = tq + e * beat / 2
            if te < stop and not intro:
                place(bed, bass(midi(root - 12 + (12 if (q == 3 and e == 1) else 0)), beat / 2 * 0.92), te)
    for k, m in enumerate(hook):
        tk = t0 + k * beat / 4
        if m and tk < stop:
            place(bed, cowbell(midi(m + 12 - (2 if b % 4 == 1 else 0))), tk, 0.75 if tk < start_full else 1.0)
# a riser into the first swap
n = int(SR * (start_full - 0.2))
if n > 0:
    t = np.arange(n) / SR
    r = bp(rng.standard_normal(n), 1500, 9000) * (t / t[-1]) ** 2 * 0.25
    place(bed, r, 0.2)
music = 0.95 * drums + bed
music = np.tanh(1.4 * music) / np.tanh(1.4)
t = np.arange(N) / SR
music *= np.clip((stop - t) / 0.02, 0, 1)  # a hard stop for the question

# ------------------------------------------------------------------ the effects
def flick():
    n = int(SR * 0.07)
    x = bp(rng.standard_normal(n), 2500, 9000) * env(n, 60)
    x[: int(0.004 * SR)] *= np.linspace(0, 1, int(0.004 * SR))
    return x * 0.5


def tap():
    n = int(SR * 0.05)
    tt = np.arange(n) / SR
    x = bp(rng.standard_normal(n), 400, 3000) * env(n, 120) + 0.4 * np.sin(2 * np.pi * 220 * tt) * env(n, 90)
    return x * 0.55


def flip():
    n = int(SR * 0.14)
    tt = np.arange(n) / SR
    sweep = bp(rng.standard_normal(n), 1800, 8000) * np.sin(np.pi * tt / tt[-1]) ** 2 * 0.35
    snap = np.zeros(n)
    k = int(0.11 * SR)
    snap[k:] = bp(rng.standard_normal(n - k), 1000, 6000) * env(n - k, 140) * 0.9
    return sweep + snap


def tick(hi):
    n = int(SR * 0.05)
    tt = np.arange(n) / SR
    f = 3100 if hi else 2400
    return (np.sin(2 * np.pi * f * tt) * env(n, 160) + bp(rng.standard_normal(n), 2000, 8000) * env(n, 400) * 0.6) * 0.5


def chime():
    n = int(SR * 1.6)
    tt = np.arange(n) / SR
    x = np.zeros(n)
    for f0, d in ((midi(88), 0.0), (midi(95), 0.11)):  # E7 then B7: a bright two-note ding
        k = int(d * SR)
        m = n - k
        tm = tt[:m]
        y = np.zeros(m)
        for ratio, amp, dec in ((1, 1, 2.2), (2.01, 0.35, 3.5), (2.76, 0.25, 5), (5.4, 0.1, 9)):
            y += amp * np.sin(2 * np.pi * f0 / 4 * ratio * tm) * np.exp(-tm * dec)
        x[k:] += y * 0.45
    return x


def whoosh(dur=0.5):
    n = int(SR * dur)
    tt = np.arange(n) / SR
    return bp(rng.standard_normal(n), 400, 4000) * np.sin(np.pi * tt / dur) ** 3 * 0.3


fx = np.zeros(N)
for k, ft in enumerate(G['flip']):
    place(fx, flip(), ft - 0.1)
for s in G['swaps']:
    place(fx, flick(), s['t'], 0.9)
    place(fx, tap(), s['t'] + s['d'] - 0.01, 0.8)
# the question: a soft boom as it lands, then the clock on the beat until the reveal
boom_n = int(SR * 0.6)
bt = np.arange(boom_n) / SR
place(fx, np.sin(2 * np.pi * (50 + 40 * np.exp(-bt * 20)) * bt) * env(boom_n, 6) * 0.8, G['question'])
k = 0
tk = G['question'] + beat
while tk < G['reveal'] - 0.1:
    place(fx, tick(k % 2 == 0), tk, 0.9)
    tk += beat
    k += 1
if a.chime:
    place(fx, chime(), G['reveal'], 0.9)
for d in (0.0, 0.45, 0.75):
    place(fx, flip(), G['reveal'] + d - 0.1, 0.8)
place(fx, whoosh(0.6), G['reset'][0] - 0.05, 0.9)

mix = (0.55 * music if a.music else 0) + fx
mix /= max(1e-6, np.abs(mix).max()) / 0.8
out_dir = Path('out') / a.film
out_dir.mkdir(parents=True, exist_ok=True)
raw = out_dir / 'mix_raw.wav'
wavfile.write(raw, SR, (np.stack([mix, mix], 1) * 32767).astype(np.int16))
master = out_dir / 'mix.wav'
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(raw), '-af', 'loudnorm=I=-14:TP=-1.0:LRA=11', '-ar', '48000', str(master)], check=True)
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', a.picture, '-i', str(master), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-shortest', a.out], check=True)
print(f'{a.out}: {len(G["swaps"])} flicks, chime at {G["reveal"]}s, master at -14 LUFS')
