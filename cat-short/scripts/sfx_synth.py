"""Synthesise the film's sound effects from noise and sine waves: free, ours, no downloads or credits.

python scripts/sfx_synth.py <outdir>

Writes 48 kHz mono WAVs. Each file's loudest moment (its "peak", for sound.json) is printed.
  whoosh_a/b  a filtered-noise swish for cuts (peak in the middle)
  pop_1..3    a short pitched blip for each letter magnet (peak at the start)
  thud        a low body hit for the dive under the bed
  clack       the carrier door latching
  hit         a low boom under the final shout
  zip         a fast upward swish for the run
"""
import sys
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

SR = 48000
rng = np.random.default_rng(7)


def t_(d):
    return np.arange(int(SR * d)) / SR


def bandsweep(d, f0, f1, q=1.2, peak=0.5):
    """Noise through a band-pass that slides f0 -> f1, with a swell that peaks at `peak` (0..1 of the length)."""
    n = int(SR * d)
    noise = rng.standard_normal(n)
    out = np.zeros(n)
    blk = 512
    for i in range(0, n, blk):
        k = i / n
        fc = f0 * (f1 / f0) ** k
        lo, hi = fc / (1 + 1 / q), min(fc * (1 + 1 / q), SR / 2 - 100)
        sos = butter(2, [lo, hi], btype='band', fs=SR, output='sos')
        out[i:i + blk] = sosfilt(sos, noise[max(0, i - 2048):i + blk])[-len(out[i:i + blk]):]
    x = np.linspace(0, 1, n)
    env = np.where(x < peak, (x / peak) ** 2, ((1 - x) / (1 - peak)) ** 1.5)
    return out * env


def blip(f, d=0.12, bend=1.6):
    t = t_(d)
    ph = 2 * np.pi * np.cumsum(f * bend ** (t / d)) / SR
    return np.sin(ph) * np.exp(-t * 28) * (1 - np.exp(-t * 900))


def low(f0, f1, d, decay):
    t = t_(d)
    ph = 2 * np.pi * np.cumsum(f0 * (f1 / f0) ** (t / d)) / SR
    return np.sin(ph) * np.exp(-t * decay) * (1 - np.exp(-t * 600))


def norm(x, db=-1.0):
    return x / (np.abs(x).max() + 1e-9) * 10 ** (db / 20)


def main():
    out = Path(sys.argv[1] if len(sys.argv) > 1 else 'public/vet/sfx')
    out.mkdir(parents=True, exist_ok=True)
    fx = {
        'whoosh_a': bandsweep(0.42, 700, 3200, peak=0.55),
        'whoosh_b': bandsweep(0.38, 2600, 900, peak=0.5),
        'pop_1': blip(720), 'pop_2': blip(860), 'pop_3': blip(1020),
        'thud': low(110, 45, 0.35, 14) + 0.25 * bandsweep(0.35, 300, 200, peak=0.03),
        'clack': norm(rng.standard_normal(int(SR * 0.05)) * np.exp(-t_(0.05) * 120)) + 0.6 * blip(1800, 0.05, 0.8),
        'hit': low(70, 38, 1.1, 3.2) + 0.2 * bandsweep(1.1, 200, 120, peak=0.02),
        'zip': bandsweep(0.3, 1200, 6000, q=2, peak=0.8),
    }
    for name, x in fx.items():
        x = norm(x)
        wavfile.write(out / f'{name}.wav', SR, (x * 32767).astype(np.int16))
        print(f'{name}.wav  {len(x) / SR:.2f}s  peak at {np.argmax(np.abs(x)) / SR:.3f}s')


if __name__ == '__main__':
    main()
