"""Synthesise the film's music bed: ours, free, no samples or credits. A ~95 BPM lo-fi/phonk-leaning beat in A minor,
in the spirit of the pigeon reel's bed (measured: ~95 BPM, phonk/chillhop, under the voice): boom-bap kick and snare,
swung hats, an 808 bass on the chord roots, a cowbell riff, soft electric-piano chords, a little vinyl crackle.

python scripts/beat_synth.py <out.wav> --length 33 --stop 29.6 [--bpm 95]

--stop  where the bed cuts out (the punchline lands in silence, as in the reference: its music drops out for 1 s)
"""
import argparse

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

SR = 44100
rng = np.random.default_rng(11)


def env_exp(n, k):
    return np.exp(-np.arange(n) / SR * k)


def kick():
    n = int(SR * 0.45)
    t = np.arange(n) / SR
    f = 48 + 110 * np.exp(-t * 28)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env_exp(n, 7) * 1.0


def snare():
    n = int(SR * 0.25)
    t = np.arange(n) / SR
    noise = sosfilt(butter(2, [1500, 7000], btype='band', fs=SR, output='sos'), rng.standard_normal(n))
    tone = np.sin(2 * np.pi * 185 * t)
    return (0.7 * noise * env_exp(n, 18) + 0.5 * tone * env_exp(n, 30)) * 0.75


def hat(open_=False):
    n = int(SR * (0.18 if open_ else 0.05))
    noise = sosfilt(butter(2, 7000, btype='high', fs=SR, output='sos'), rng.standard_normal(n))
    return noise * env_exp(n, 14 if open_ else 70) * 0.28


def cowbell(f):
    n = int(SR * 0.22)
    t = np.arange(n) / SR
    sq = lambda ff: np.sign(np.sin(2 * np.pi * ff * t))
    x = 0.5 * sq(f) + 0.5 * sq(f * 1.48)
    x = sosfilt(butter(2, [f * 0.8, f * 4], btype='band', fs=SR, output='sos'), x)
    return x * env_exp(n, 16) * 0.35


def bass808(f, dur):
    n = int(SR * dur)
    t = np.arange(n) / SR
    x = np.sin(2 * np.pi * f * t + 0.3 * np.sin(2 * np.pi * f * t))
    a = np.minimum(1, t * 200) * np.exp(-t * 1.6)
    return np.tanh(1.6 * x) * a * 0.55


def epiano(freqs, dur):
    n = int(SR * dur)
    t = np.arange(n) / SR
    x = np.zeros(n)
    for f in freqs:
        mod = np.sin(2 * np.pi * f * 2 * t) * 1.2 * np.exp(-t * 3)  # a little FM bell for the tine
        x += np.sin(2 * np.pi * f * t + mod)
    trem = 1 + 0.15 * np.sin(2 * np.pi * 4.5 * t)
    a = np.minimum(1, t * 60) * np.exp(-t * 0.9)
    return x / len(freqs) * a * trem * 0.32


def place(buf, x, at):
    i = int(at * SR)
    if i >= len(buf):
        return
    j = min(len(buf), i + len(x))
    buf[i:j] += x[: j - i]


def midi(m):
    return 440 * 2 ** ((m - 69) / 12)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('out')
    ap.add_argument('--length', type=float, default=33)
    ap.add_argument('--stop', type=float, default=None)
    ap.add_argument('--bpm', type=float, default=95)
    a = ap.parse_args()

    beat = 60 / a.bpm
    n = int(SR * a.length)
    drums = np.zeros(n)
    music = np.zeros(n)
    # i - VI - iv - V in A minor: Am, F, Dm, E (one chord a bar)
    prog = [(57, [57, 60, 64, 67]), (53, [53, 57, 60, 64]), (50, [50, 53, 57, 60]), (52, [52, 56, 59, 62])]
    cow = [69, 72, 76, 72, 74, 72, 69, 67]  # an eighth-note cowbell figure, played on the off-beats
    swing = 0.12 * beat  # late second eighth

    bars = int(a.length / (4 * beat)) + 1
    for b in range(bars):
        t0 = b * 4 * beat
        root, chord = prog[b % 4]
        # drums: kick on 1 and the "and" of 2, snare on 2 and 4, swung eighth hats, an open hat to end each 4 bars
        for k in (0, 1.5, 2.75):
            if not (k == 2.75 and b % 2 == 0):
                place(drums, kick(), t0 + k * beat)
        for s in (1, 3):
            place(drums, snare(), t0 + s * beat)
        for e in range(8):
            at = t0 + e * beat / 2 + (swing if e % 2 else 0)
            place(drums, hat(open_=(e == 7 and b % 4 == 3)), at)
        # 808 on the root, an octave down
        place(music, bass808(midi(root - 12), 2 * beat), t0)
        place(music, bass808(midi(root - 12), 1.2 * beat), t0 + 2.5 * beat)
        # electric piano: the chord on 1, a softer stab on the "and" of 3
        place(music, epiano([midi(m) for m in chord], 3.5 * beat), t0)
        place(music, 0.5 * epiano([midi(m + 12) for m in chord[1:]], 1.0 * beat), t0 + 2.5 * beat)
        # the cowbell riff every other bar
        if b % 2 == 1:
            for e, m in enumerate(cow):
                place(music, cowbell(midi(m + 12)), t0 + e * beat / 2 + (swing if e % 2 else 0))

    mix = 0.9 * drums + music
    # lo-fi: roll off the very top, a little tape saturation, a bed of vinyl crackle
    mix = sosfilt(butter(2, 9000, btype='low', fs=SR, output='sos'), mix)
    mix = np.tanh(1.3 * mix) / np.tanh(1.3)
    crackle = (rng.random(n) < 0.0009) * rng.standard_normal(n) * 0.15
    crackle += sosfilt(butter(1, [800, 5000], btype='band', fs=SR, output='sos'), rng.standard_normal(n)) * 0.006
    mix += crackle

    t = np.arange(n) / SR
    fade_in = np.minimum(1, t / 0.15)
    mix *= fade_in
    if a.stop is not None:
        # a hard stop with a few ms of fade, then silence: the punchline lands with nothing under it
        mix *= np.clip((a.stop - t) / 0.03, 0, 1)
    else:
        mix *= np.clip((a.length - t) / 1.0, 0, 1)
    mix = mix / (np.abs(mix).max() + 1e-9) * 0.89
    stereo = np.stack([mix, mix], axis=1)
    wavfile.write(a.out, SR, (stereo * 32767).astype(np.int16))
    print(f'{a.out}: {a.length:.1f}s at {a.bpm:.0f} BPM, stops at {a.stop}')


if __name__ == '__main__':
    main()
