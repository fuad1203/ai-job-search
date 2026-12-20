// Every film in this project. A new film: copy films/starter (the minimal template, a day and a night look) or
// films/mill (the full worked example) to films/<name>, then add it here.
import { FilmDef } from '../types';
import { mill } from './mill';
import { starterDay, starterNight } from './starter';
import { vet } from './vet';
import { diet } from './diet';
import { speaker } from './speaker';

export const FILMS: FilmDef[] = [speaker, diet, vet, mill, starterDay, starterNight];
