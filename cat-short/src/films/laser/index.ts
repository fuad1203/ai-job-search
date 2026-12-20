// "Di Laser" (episode 9): Sir Biscuit finally pounces on the red dot and lands in the vet carrier. Voices: Denzel, and Mommy.
import { FilmDef, Word } from '../../types';
import { DURATION, Film } from './film';
import words from './words.json';

export const laser: FilmDef = {
  id: 'Laser',
  duration: DURATION,
  words: words as Word[],
  voice: 'laser/voice.wav',
  // the same captions as the series (the series' look): 3 words, ~70% down, Fredoka, white with a dark outline, coral shouts
  captions: { words: 3, minHold: 0.5, y: 0.7, lead: 0.03, font: 'Fredoka', weight: 700, size: 92, color: '#FFFFFF', stroke: 9, strokeColor: '#141420', shadow: '0px 5px 10px rgba(0,0,0,0.5)', punchColor: '#FF6F61', punchScale: 1.7 },
  create: (canvas, o) => Film.create(canvas, o),
};
