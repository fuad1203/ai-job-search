// "Di Video Call" (episode 5): Sir Biscuit fools the pet camera with a photo and throws a party; Mommy presses rotate. Voices: Denzel, and Mommy through the camera.
import { FilmDef, Word } from '../../types';
import { DURATION, Film } from './film';
import words from './words.json';

export const call: FilmDef = {
  id: 'Call',
  duration: DURATION,
  words: words as Word[],
  voice: 'call/voice.wav',
  // the same captions as the series (the series' look): 3 words, ~70% down, Fredoka, white with a dark outline, coral shouts
  captions: { words: 3, minHold: 0.5, y: 0.7, lead: 0.03, font: 'Fredoka', weight: 700, size: 92, color: '#FFFFFF', stroke: 9, strokeColor: '#141420', shadow: '0px 5px 10px rgba(0,0,0,0.5)', punchColor: '#FF6F61', punchScale: 1.7 },
  create: (canvas, o) => Film.create(canvas, o),
};
