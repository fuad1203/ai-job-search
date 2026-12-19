// "Mi learn fi spell" (story C): Sir Biscuit, the tuxedo cat in the tam. Voice: ElevenLabs Denzel, take 1.
import { FilmDef, Word } from '../../types';
import { DURATION, Film } from './film';
import words from './words.json';

export const vet: FilmDef = {
  id: 'Vet',
  duration: DURATION,
  words: words as Word[],
  voice: 'vet/voice.wav',
  // the genre (STYLE.md, 4 reels): 3 words, centre ~70% down, ~4.8% of the frame tall, synced to the voice,
  // white with a dark outline; our font is Fredoka (open), our shout colour coral (PILES.md)
  captions: { words: 3, minHold: 0.5, y: 0.7, lead: 0.03, font: 'Fredoka', weight: 700, size: 92, color: '#FFFFFF', stroke: 9, strokeColor: '#141420', shadow: '0px 5px 10px rgba(0,0,0,0.5)', punchColor: '#FF6F61', punchScale: 1.7 },
  create: (canvas, o) => Film.create(canvas, o),
};
