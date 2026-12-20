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

## Round 5: "Mi run come": the cat ran into the lens

- **Gap**: he ran straight at the camera, so the second half of the shot was a black frame. A first fix (a diagonal
  past the lens) left the frame empty instead.
- **Fix** (`film.ts`): he runs out on a diagonal across the floor (`RUN_FROM` to `RUN_TO`), and the camera, further
  back, pans with him, leading toward his face.
- **Checked**: `out/vet/r5_run.jpg`.

## v2 measured (rounds 1 to 5)

| Measure | Theirs | v1 | v2 |
|---|---|---|---|
| Cuts / min | 30.5 to 65.5 | 51 | 63.3 |
| Mean shot (s) | 0.9 to 1.87 | 1.14 | 0.92 |
| Brightness | 0.44 to 0.63 (median 0.531) | 0.517 | 0.533 |
| Saturation | 0.31 to 0.44 | 0.338 | 0.342 |
| Warmth | 0.00 to 0.20 (median 0.075) | -0.005 | 0.070 |
| Caption words | mode 3 | 2 | 2 |
| WPM while talking | 131 to 217 (pigeon 205 to 217) | 176 | 176 |
| Talking (%) | 61 to 99.5 | 88.8 | 88.8 |
| Loudness | -14.1 to -14.5 | -14.3 | -14.3 |

Brightness and warmth land on their medians. The detector found 8 more "cuts". These are the N and O magnets
popping on, and the camera riding along TREAT, which reads like the quick punch cuts in the pigeon reels. Still
inside their range, so they stay.

**Scores (v2, Claude scored it)**: look 6.5, motion 6.5, edit pace 8, captions 8, sound 6, story 7.

## Round 6: the narrator is slower than the pigeon reels (measured)

- **Gap**: 176 wpm while talking against 205 to 217 in the two Patois reels. Talking time already matches (88.8%),
  so closing pauses (`tighten.py`) would slow the speech, not speed it.
- **Fix**: the whole take sped up 1.1x with ffmpeg `atempo` (time-domain, pitch kept), and `words.json` scaled to
  match. Every cut, caption and effect reads its time from the words, so the film tightens with it: 34.1 s to about
  31.1 s. Expected about 194 wpm. The originals are kept as `voice_1x.wav` and `words_1x.json`. No credits spent.
- **For you to judge**: listen to the 1.1x take against `voice_1x.wav` (or the sent take 1). If it sounds rushed or
  thin, undo by copying the two `_1x` files back.

## Round 7: spelled letters flash one at a time (captions measure 2 words against their 3)

- **Gap**: every spelled letter ends a sentence ("V."), so each became its own one-letter caption.
- **Fix** (`src/Captions.tsx`): a run of spelled letters builds up in one caption as each letter is said:
  "V." then "V. E." then "V. E. T."; at the end of TREAT it reads "T. R. E. A. T.".
- **Checked**: `out/vet/r7_caps.jpg`.

## Round 8: "Under di bed." hid his eyes, and his tam vanished in tight spaces

- **Gap**: under the bed, the rail cut across his eyes. Under the bed and in the carrier (where he's drawn smaller),
  his tam sat inside the rail or the carrier roof, so our signature prop disappeared in the last four shots.
- **Fix** (`film.ts`): the camera is at floor level, under the rail. He's drawn at 0.42 scale under the bed and 0.5
  in the carrier, so he fits with the tam on, and the cameras moved in to keep his face the same size.
- **Checked**: `out/vet/r8_tam.jpg`.

## Round 9: our effects were generic; theirs are cartoon gags (heard)

- **Gap**: their effects are named gags on story beats (boing, record scratch, coin, slide whistle, bass boom;
  `STYLE.md`). Ours were mostly whooshes and pops, with whooshes on half the cuts.
- **Fix** (`scripts/sfx_synth.py`, `sound.json`): four more of our own synthesised gags: a record scratch as Monday
  turns the story, a coin chime on his smug "already", a slide whistle up on "Mi gone", and a boing as he lands in
  the carrier on "out". Whooshes thinned from 14 to 10 to keep the effect count inside their range.
- **For you to judge**: synthesised effects are clean but plain beside library recordings. ElevenLabs sound
  effects (about 15 to 20 credits each) could replace the four gags if they sound thin to you.

## v3 measured (rounds 6 and 9: voice 1.1x, gag effects; picture as v2)

| Measure | Theirs | v2 | v3 |
|---|---|---|---|
| Duration (s) | 21 to 50 | 34.1 | 31.1 |
| Cuts / min | 30.5 to 65.5 | 63.3 | 67.6 |
| Mean shot (s) | 0.9 to 1.87 | 0.92 | 0.86 |
| WPM while talking | 131 to 217 (pigeon 205 to 217) | 176 | 189 |
| Talking (%) | 61 to 99.5 | 88.8 | 90.1 |
| Words in first 3 s | 7 to 10 | 11 | 11 |
| Brightness | median 0.531 | 0.533 | 0.536 |
| Warmth | median 0.075 | 0.070 | 0.073 |
| Loudness | -14.1 to -14.5 | -14.3 | -14.2 |
| Effect candidates / min | 24 to 62 | 59.8 | 56 |

The pace is now inside their range. The shorter film pushed cuts per minute just past their fastest reel.

## Round 10: three of our "cuts" are camera whips (measured)

- **Gap**: 67.6 cuts a minute against at most 65.5. Matching the detector's cuts to our shot starts: of 35, the
  three quick eased hops along TREAT (on R, A and the last T) counted as cuts, as did the O magnet popping on and a
  doubled detection on the Monday dissolve.
- **Fix** (`film.ts`): the TREAT camera pans along the word in one smooth move as the letters land, then pulls back.
  Expected about 62 a minute.
- **Checked**: `out/vet/r10_pan.jpg` (every letter still in frame as it lands).

## v5 measured (rounds 1 to 10; v4 was stopped part-way and folded into v5)

| Measure | Theirs (4 reels) | v1 | v5 |
|---|---|---|---|
| Duration (s) | 21 to 50 | 34.1 | 31.1 |
| Cuts / min | 30.5 to 65.5 | 51 | 65.7 |
| Mean shot (s) | 0.9 to 1.87 | 1.14 | 0.89 |
| First cut (s) | 0.3 to 2.2 | 0.77 | 0.70 |
| Brightness | median 0.531 | 0.517 | 0.532 |
| Saturation | median 0.340 | 0.338 | 0.339 |
| Warmth | median 0.075 | -0.005 | 0.076 |
| Caption y (%) | 66.6 to 72 | 70.3 | 70.3 |
| Caption height (%) | 4.6 to 5.2 | 5.16 | 5.23 |
| Caption vs voice (s) | about 0 | -0.10 | -0.07 |
| Caption words | mode 3 | 2 | 2 |
| WPM while talking | 131 to 217 (pigeon 205 to 217) | 176 | 189 |
| Talking (%) | 61 to 99.5 | 88.8 | 90.1 |
| Loudness (LUFS) | -14.1 to -14.5 | -14.3 | -14.2 |
| Effect candidates / min | 24 to 62 | 59.8 | 56 |
| Music heard (%) | 0 to 92 | 0 | 0 |

Every measure is inside their range or on their median. Cuts per minute sit level with their fastest reel (the
pigeon reels, 58.8 and 65.5). Caption groups still measure 2 words, because the script's short sentences ("Mi
gone.", "Under di bed.") break groups early. That's the script's rhythm, so it stays.

## Scores now (v5, Claude scored it)

| | v1 | v5 | What holds it back |
|---|---|---|---|
| Look | 6 | 7 | The hamster reels are faceted low-poly like ours; the pigeon reels are smoother, more detailed 3D with a busier set |
| Motion | 6 | 7 | The cat's run pose is a stretched blob; Mommy's arms are stiff boxes |
| Edit pace | 8 | 8.5 | On their pace; the TREAT pan and magnet pops act as punch cuts |
| Captions | 8 | 8.5 | Their size, place and timing; letters build up as they're spelled |
| Sound | 6 | 6.5 | Synthesised effects are plain; no music bed (two of their four have one) |
| Story | 6 | 7.5 | Every beat now reads; the twist (TREAT) lands in frame |

## Open gaps, and why the loop stopped here

1. **Look**: the hamster reels are faceted low-poly, flat-shaded, close to ours. The pigeon reels are smoother and
   more detailed (glossy eyes, a gold chain, a dressed street set with shop fronts and flowers). Matching the
   pigeon's level means smoother models and richer sets, which is slow to build in code here.
2. **Music**: your call (the yours pile). Options: none (now); a low reggae/one-drop riddim I can synthesise for free
   (will sound basic); or ElevenLabs music, about 1,000 credits a minute (about 520 for this film).
3. **Render speed**: about 25 minutes a render on this CPU-only container (no GPU; WebGL runs on SwiftShader).
   Each full measured round costs about 40 minutes, so the loop is slow. A GPU machine would cut that to minutes.

## For you to judge

- **The voice at 1.1x** (round 6): Claude measured it but didn't hear it. Listen to v5 against take 1. If it sounds
  rushed or thin, copy `public/vet/voice_1x.wav` back over `voice.wav` and `src/films/vet/words_1x.json` over
  `words.json`, then re-render (the film is built from the words, so it follows).
- **The Patois**: written by Claude, not checked by a native speaker. Worth a read by someone who speaks it before
  posting.
- **The synthesised effects** (round 9): replace any that sound thin with ElevenLabs effects (about 15 to 20
  credits each), only if you say so.
- **Music**: see open gap 2.

## Round 11: music (your choice: a free beat in the spirit of the pigeon reel)

- **Fix** (`scripts/beat_synth.py`, `sound.json`): our own synthesised beat, no samples or credits. It's 95 BPM in
  A minor: boom-bap kick and snare, swung hats, an 808 bass, a cowbell riff, soft electric-piano chords and light
  vinyl crackle. It cuts out just before "LAAAWD!" so the shout lands in silence, the same drop the reference uses.
- **Measured** (on the v5 picture, remixed): tempo 94.9 BPM (theirs 95), heard as chillhop (theirs phonk/chillhop),
  bed -17.6 dB under the voice at `bed_under` 16 (theirs -17.5; 20 gave -24.1, 14 gave -14.3), -14.2 LUFS.
- **Final film**: `deliver/sir_biscuit_final.mp4` (v5 picture with this mix).
- **Also made**: the profile picture `deliver/sirbiscuit_profile.png`, a caption-free close-up from the film.
