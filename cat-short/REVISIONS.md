# Vet: revision log

The Patois pet-narrator film "Mi read too good" (original story, our cast: Sir Biscuit the tuxedo cat in his tam, and
Mommy; our apartment set). Each round: the gap found against their videos, the fix, and where it was checked. Their
numbers: `teardown/` (4 reels, measured with reverse-video; targets in `STYLE.md`). Ours: the same `measure.py` on
our mixed renders, each in a new work folder. Scores are out of 10, the keep pile for closeness to their videos and
the yours pile against our choices in `PILES.md`: look, motion, edit pace, captions, sound, story. Claude scored them.

## Before version 1: framing passes on stills (19 Dec)

- **Gap**: close-ups too tight; the carrier was solid (the cat hidden inside it); the cat under the bed was hidden by
  the blanket; the fridge magnets were cropped; Mommy's glasses read as red eyebrows.
- **Fix** (`film.ts`, `world.ts`): pulled the cameras back; opened the carrier's front; shortened the blanket
  overhang; recoloured the glasses dark. In the carrier, the cat is now drawn at 0.6 scale, so he sits upright
  instead of being squashed flat.
- **Checked**: `out/vet_sheet_v1b.jpg` and `out/vet_fix.jpg`.

## Sound for version 1

- Voice: Denzel take 1 (ElevenLabs, `voice.json`), no processing beyond a ±1.5 dB EQ.
- Effects: our own, synthesised by `scripts/sfx_synth.py` (whooshes, pops, thud, clack, zip, hit). No downloads
  and no credits. Whooshes sit on every other cut (theirs: about half the cuts). Pops land on each magnet letter,
  and a low hit lands under "LAAAWD!".
- No music bed. Two of the four reference reels have none.
- Mix: -14.21 LUFS, -1.45 dBTP.

## v1 measured (full render, 1571 s on CPU; mix -14.23 LUFS)

| Measure | Theirs (4 reels) | v1 |
|---|---|---|
| Duration (s) | 21 to 50 | 34.1 |
| Cuts / min | 30.5 to 65.5 | 51 |
| Mean shot (s) | 0.9 to 1.87 | 1.14 |
| First cut (s) | 0.3 to 2.2 | 0.77 |
| Brightness | 0.44 to 0.63 | 0.517 |
| Saturation | 0.31 to 0.44 | 0.338 |
| Warmth | 0.00 to 0.20 (median 0.075) | -0.005 |
| Caption y (%) | 66.6 to 72 | 70.3 |
| Caption height (%) | 4.6 to 5.2 | 5.16 |
| Caption words | 2 to 3 (mode 3) | 2 |
| Captions all caps (%) | 2 to 24 | 25.6 |
| WPM while talking | 131 to 217 (pigeon 205 to 217) | 176 |
| Talking (%) | 61 to 99.5 | 88.8 |
| Loudness (LUFS) | -14.1 to -14.5 | -14.3 |
| Music heard (%) | 0 to 92 | 0 |
| Effect candidates / min | 24 to 62 | 59.8 |

Inside their range on every measure except warmth (a little cool). The pace of the voice is at the slow end for
the pigeon reels. Contact sheet: `out/vet/v1_sheet.jpg`.

**Scores (v1, Claude scored it)**: look 6, motion 6, edit pace 8, captions 8, sound 6, story 6. The story score is
held down by the twist (TREAT), which didn't read.

## Round 1: the twist doesn't read

- **Gap**: in "T. R. E. A. T." the camera framed a fixed slice of a word wider than the frame. The first T fell out
  of frame, and every frame showed one or two letters cut in half. The last T was mint on the mint fridge, so it
  disappeared. The N/O shot cut the N in half too.
- **Fix** (`film.ts`, `world.ts`): the camera now rides along the word, landing on each letter as it's said, then
  pulls back on the last T to show TREAT whole. Letters are tighter, the message sits left of the fridge handle,
  and the mint magnet colour is now navy. The N/O shot is centred on the message.
- **Checked**: `out/vet/r1_treat.jpg`, `out/stills/f0652.png`.

## Round 2: "V. E. T.": the hidden carrier read as a red wall

- **Gap**: the low shot behind Mommy had the camera next to the fridge, so the carrier filled the lens (the sheet
  showed a red block and a trouser leg). The joke (she's hiding the carrier behind her back) didn't read.
- **Fix** (`film.ts`): the carrier now hangs from her hands behind her back in all three shots where she has it
  (Monday, "time fi di", the V-E-T shot). In the V-E-T shot it's turned side-on, bars to the lens, and the camera is
  a three-quarter view from behind, high enough to see her head.
- **Checked**: `out/stills/f0480.png`, `out/vet/r2_back.jpg`.

## Round 3: "when Mommy sleep" read as a dark lump

- **Gap**: the sleeping shot showed the back of a head and a purple box on a blue bed, at a shallow angle. Nothing
  said "asleep".
- **Fix** (`film.ts`, `world.ts`, `engine/lowpoly.ts`): the camera looks steeply down from the foot of the bed. Her
  head is tilted on the pillow so her face is upright to the lens. Three cartoon Zs (flat, unlit, Fredoka with an
  ink stroke) rise and fade from her head. The eye highlights now hide when the lids are shut; before, they read
  as open eyes.
- **Checked**: `out/stills/f0140.png`.

## Round 4: the picture is a little cool (measured)

- **Gap**: v1 warmth -0.005 against their median 0.075 (range 0.00 to 0.20).
- **Fix** (`film.ts`, `gradeOf`): a global warm offset of +0.05 on every look (the shader adds warm to R and takes
  0.6x from B).
- **Checked** on 8 stills against the same v1 frames: warmth rose about +0.075 a frame, brightness about +0.013
  (0.517 toward their 0.531). Full measure on the next render.
