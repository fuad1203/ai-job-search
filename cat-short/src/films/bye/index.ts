// "Bye" (episode 24): the New Year dance, then the message goes wrong. Voices: Denzel, and Denzel slowed for the turn.
import { FilmDef, Word } from '../../types';
import { DURATION, Film } from './film';
import { Overlay } from './overlay';
import words from './words.json';

export const bye: FilmDef = {
  id: 'Bye',
  duration: DURATION,
  words: words as Word[],
  voice: 'bye/voice.wav',
  // lower and smaller than the series' usual: the reference sets its captions near the bottom, 3 words at a time
  captions: { words: 3, minHold: 0.5, y: 0.8, lead: 0.03, font: 'Fredoka', weight: 700, size: 74, color: '#FFFFFF', stroke: 8, strokeColor: '#141420', shadow: '0px 5px 10px rgba(0,0,0,0.5)', punchColor: '#FF6F61', punchScale: 1.5 },
  overlay: Overlay,
  create: (canvas, o) => Film.create(canvas, o),
};
