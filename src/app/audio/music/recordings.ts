/** @central The recordings of the old pieces, as `npm run press:old-pieces` and `npm run press:song` write them. */
import cathedral from '../../../../assets/old-pieces/cathedral.mp3';
import caves from '../../../../assets/old-pieces/caves.mp3';
import chant from '../../../../assets/old-pieces/chant.mp3';
import endaro from '../../../../assets/old-pieces/endaro.mp3';
import flute from '../../../../assets/old-pieces/flute.mp3';
import footsteps from '../../../../assets/old-pieces/footsteps.mp3';
import gymnopedie from '../../../../assets/old-pieces/gymnopedie.mp3';
import prairie from '../../../../assets/old-pieces/prairie.mp3';
import rift from '../../../../assets/old-pieces/rift.mp3';
import steppe from '../../../../assets/old-pieces/steppe.mp3';
import type { Recordings } from './old-pieces.ts';

export const RECORDINGS: Recordings = { cathedral, endaro, chant, steppe, flute, gymnopedie, footsteps, caves, prairie, rift };
