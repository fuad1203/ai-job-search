// Every film in this project. A new film: copy films/starter (the minimal template, a day and a night look) or
// films/mill (the full worked example) to films/<name>, then add it here.
import { FilmDef } from '../types';
import { mill } from './mill';
import { starterDay, starterNight } from './starter';
import { vet } from './vet';
import { diet } from './diet';
import { speaker } from './speaker';
import { vacuum } from './vacuum';
import { call } from './call';
import { jar } from './jar';
import { bath } from './bath';
import { tree } from './tree';
import { laser } from './laser';
import { resolution } from './resolution';
import { box } from './box';
import { ginger } from './ginger';
import { birthday } from './birthday';
import { date } from './date';
import { bird } from './bird';
import { ghost } from './ghost';
import { scale } from './scale';
import { powers } from './powers';
import { ring } from './ring';
import { shuffle } from './shuffle';
import { santa } from './santa';
import { twin } from './twin';
import { live } from './live';
import { chicken } from './chicken';
import { bye } from './bye';

export const FILMS: FilmDef[] = [bye, chicken, live, twin, santa, shuffle, ring, powers, scale, date, bird, ghost, birthday, ginger, box, resolution, laser, tree, bath, jar, call, vacuum, speaker, diet, vet, mill, starterDay, starterNight];
