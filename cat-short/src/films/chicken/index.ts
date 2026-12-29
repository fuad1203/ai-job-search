// "Di Chicken" (episode 23): imagine yuh tief di chicken an haffi act normal... it was his birthday chicken. Voices: Denzel, Mommy.
import { FilmDef, Word } from '../../types';
import { DURATION, Film } from './film';
import words from './words.json';
import { Overlay } from './overlay';

export const chicken: FilmDef = {
  id: 'Chicken',
  duration: DURATION,
  words: words as Word[],
  voice: 'chicken/voice.wav',
  // the same captions as the series (the series' look): 3 words, ~70% down, Fredoka, white with a dark outline, coral shouts
  captions: { words: 2, minHold: 0.5, y: 0.7, lead: 0.03, font: 'Fredoka', weight: 700, size: 92, color: '#FFFFFF', stroke: 9, strokeColor: '#141420', shadow: '0px 5px 10px rgba(0,0,0,0.5)', punchColor: '#FF6F61', punchScale: 1.7 },
  overlay: Overlay,
  create: (canvas, o) => Film.create(canvas, o),
};
