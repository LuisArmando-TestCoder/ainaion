/** @central What is added to the stone of the rift without touching its formula: biome volumes that take a box of it over, and carvers that take air out of it, all in the metres of the rift. A new part is written in a file of its own and named here. */
import type { FieldPlan } from '../density/density-field.ts';
import { HOTEL_CARVERS } from '../hotel/hotel-mouth.ts';
import { chordCarver } from './chord-mouth.ts';
import { farCarvers } from './far-cave.ts';

export const riftAdditions = (): Pick<FieldPlan, 'volumes' | 'carvers'> => ({ volumes: [], carvers: [...farCarvers, ...HOTEL_CARVERS, chordCarver] });
