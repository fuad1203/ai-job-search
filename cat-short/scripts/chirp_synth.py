"""Cartoon birdsong for a gag (Di Speaker's "relaxing bird sounds"): a few quick sine chirps, ours, free.

python scripts/chirp_synth.py <out.wav> [--length 2.2]
"""
import argparse
import numpy as np
from scipy.io import wavfile

SR = 44100
ap = argparse.ArgumentParser()
ap.add_argument('out')
ap.add_argument('--length', type=float, default=2.2)
a = ap.parse_args()
rng = np.random.default_rng(7)
x = np.zeros(int(a.length * SR))
t0 = 0.0
while t0 < a.length - 0.25:
    n = rng.integers(2, 5)  # a phrase: two to four chirps
    for _ in range(n):
        d = rng.uniform(0.05, 0.09)
        f0, f1 = rng.uniform(2600, 3400), rng.uniform(4200, 5600)
        tt = np.arange(int(d * SR)) / SR
        f = np.linspace(f0, f1, tt.size) if rng.random() < 0.6 else np.linspace(f1, f0, tt.size)
        s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * tt / d) ** 2
        s *= 1 + 0.3 * np.sin(2 * np.pi * 38 * tt)  # a warble
        i = int(t0 * SR)
        x[i:i + s.size] += s[: max(0, x.size - i)]
        t0 += d + rng.uniform(0.02, 0.05)
    t0 += rng.uniform(0.15, 0.35)
x = x / np.max(np.abs(x)) * 0.8
wavfile.write(a.out, SR, (x * 32767).astype(np.int16))
print(f'{a.out}: {a.length:.1f}s')
