"""Write one episode of the card-shuffle game: every move, on the beat, and the answer worked out from the moves.

python scripts/shuffle_game.py --film shuffle --seed 7 --level expert --queen 1

The film (src/films/<film>/film.ts) and the sound (scripts/shuffle_audio.py) both read src/films/<film>/game.json,
so the picture, the clicks and the answer can never disagree. Slots are 0, 1, 2 from the viewer's left; the
on-screen numbers are slot + 1. The answer is never typed by hand: it is wherever the queen's card ends up.

Levels (the swap mix per beat at 132 BPM):
  easy    one slow swap a beat, a rest beat now and then
  medium  mostly one swap a beat, a few double-time pairs
  hard    a third of the beats double-time
  expert  double-time bursts, few rests, and a late rush
"""
import argparse
import json
import random
from pathlib import Path

LEVELS = {
    #          single, double, rest   (shares of beats)
    'easy': (0.75, 0.0, 0.25),
    'medium': (0.72, 0.13, 0.15),
    'hard': (0.58, 0.32, 0.10),
    'expert': (0.62, 0.28, 0.10),
}

ap = argparse.ArgumentParser()
ap.add_argument('--film', default='shuffle')
ap.add_argument('--seed', type=int, default=7)
ap.add_argument('--level', default='expert', choices=list(LEVELS))
ap.add_argument('--queen', type=int, default=1, help='the queen\'s starting slot (0 left, 1 middle, 2 right)')
ap.add_argument('--bpm', type=float, default=132)
ap.add_argument('--title', default=None, help='the gold word of the title, default the level ("Expert")')
a = ap.parse_args()

rnd = random.Random(a.seed)
beat = 60 / a.bpm
p_single, p_double, _ = LEVELS[a.level]

# the timeline, in beats where it is musical (measured from the reference: flip 0.6-1.0 s, shuffle to 20.4 s,
# question 20.8-24.0 s, reveal 24.0 s, back to the opening layout by 26.5 s, 26.9 s long)
FLIP = [0.55, 0.72, 0.89]
FIRST_BEAT = 3  # the first swap lands on the 4th beat (1.36 s at 132 BPM)
LAST_T = 20.1  # no swap starts after this
STOP = 20.45  # the hands come to rest, the music stops
QUESTION = 20.8
REVEAL = 24.0
RESET = (25.85, 26.45)
END = 26.9

pairs = [(0, 1), (1, 2), (0, 2)]
swaps = []
b = FIRST_BEAT
last_rest = True
last_pair = None
while b * beat < LAST_T:
    t = b * beat
    r = rnd.random()
    late = t > 15.5  # the late rush: no rests, more doubles
    if not late and not last_rest and r > p_single + p_double:
        last_rest = True
        b += 1
        continue
    last_rest = False
    double = r < p_double * (1.6 if late and a.level in ('hard', 'expert') else 1)
    n = 2 if double else 1
    d = (beat / 2 * 0.9) if double else beat * 0.84
    for k in range(n):
        choice = [p for p in pairs if p != last_pair] if rnd.random() < 0.7 else pairs
        i, j = rnd.choice(choice)
        last_pair = (i, j)
        swaps.append({'t': round(t + k * beat / 2, 4), 'd': round(d, 4), 'i': i, 'j': j, 'over': rnd.choice([i, j])})
    b += 1

# follow the queen through every swap
slot = a.queen
for s in swaps:
    if slot == s['i']:
        slot = s['j']
    elif slot == s['j']:
        slot = s['i']
answer = slot

game = {
    '_about': 'written by scripts/shuffle_game.py: do not edit by hand (the answer is worked out from the swaps)',
    'seed': a.seed,
    'level': a.level,
    'title': a.title or a.level.capitalize(),
    'bpm': a.bpm,
    'queen': a.queen,
    'answer': answer,
    'flip': FLIP,
    'stop': STOP,
    'question': QUESTION,
    'reveal': REVEAL,
    'reset': list(RESET),
    'end': END,
    'swaps': swaps,
}
out = Path('src/films') / a.film / 'game.json'
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(game, indent=1))
doubles = sum(1 for s in swaps if s['d'] < beat * 0.6)
print(f'{out}: {len(swaps)} swaps ({doubles} double-time), queen starts in slot {a.queen + 1}, ends in slot {answer + 1}')
