// "Follow the Queen" (game reel 1): an old dealer with a white beard shuffles three cards on the beat; which one is the queen?
import React from 'react';
import { FilmDef } from '../../types';
import { DURATION, Film } from './film';
import { Overlay } from './overlay';

export const shuffle: FilmDef = {
  id: 'Shuffle',
  duration: DURATION,
  words: [],
  overlay: (p: { t: number }) => React.createElement(Overlay, p),
  create: (canvas, o) => Film.create(canvas, o),
};
