/** @central What moves on each kind of water, from coarse to fine. The sea and the lagoon are stirred by wind: gusts pass over them, and where one passes the small waves stand up and the water darkens; the swell carries the waves, the waves the chop, the chop the ripples, and the finest shivers gather on the steep front of a ripple, held by the pull of the skin and not by weight. Running water is stirred by its own current: it wells up in boils, those fold into riffles, and the riffles wear the ripples. Water that nothing stirs, a pool under the stone or a finger of water over salt, only breathes. `froths` says by how much a layer gathers foam on its crests. A new water is a new list here and a line of STILL_WATERS, and no new code. */
import type { WaterGrammar } from '../water-skin.wgsl.ts';

const SEA_SKIN = {
  blows: 0.7,
  layers: [
    { name: 'gust', like: "a cat's paw that darkens a bay as it passes", made: 'boils', metres: [22, 14], swirls: 0.04, drifts: 1.6, warps: 1.6, steep: [0, 0], stirredBy: 'wind' },
    { name: 'swell', like: 'long waves that come from another wind', made: 'trains', metres: [9, 5], trains: 3, spreads: 0.5, crisp: 1, steep: [0.02, 0.04], stirredBy: 'wind' },
    { name: 'eddy', like: 'slow turning water under the waves', made: 'boils', metres: [3.4, 2.5], swirls: 0.35, warps: 0.34, steep: [0.006, 0.012], stirredBy: 'wind' },
    { name: 'wave', like: 'the waves a breeze has raised', made: 'trains', metres: [2.9, 1.15], trains: 5, spreads: 1.1, crisp: 1.3, steep: [0.02, 0.062], stirredBy: 'wind', heeds: [{ of: 2, by: 0.4 }, { of: 3, by: 0.5 }] },
    { name: 'chop', like: 'short waves that cross each other', made: 'trains', metres: [0.85, 0.33], trains: 5, spreads: 1.5, crisp: 1.3, steep: [0.016, 0.07], stirredBy: 'wind', heeds: [{ of: 1, by: 0.6 }, { of: 2, by: 0.8 }, { of: 4, by: 0.9 }], froths: 0.3 },
    { name: 'fold', like: 'short creases where two waves meet', made: 'boils', metres: [0.34, 0.27], swirls: 1.3, warps: 0.035, steep: [0.012, 0.045], stirredBy: 'wind', heeds: [{ of: 1, by: 0.8 }, { of: 5, by: 1.1 }] },
    { name: 'ripple', like: 'ripples on the back of the chop', made: 'trains', metres: [0.2, 0.08], trains: 4, spreads: 1.2, crisp: 1, steep: [0.01, 0.075], stirredBy: 'wind', heeds: [{ of: 2, by: 0.6 }, { of: 6, by: 1.3 }] },
    { name: 'shiver', like: 'the fine lines that run before a ripple', made: 'trains', metres: [0.048, 0.019], trains: 4, spreads: 0.7, crisp: 0.8, steep: [0.004, 0.065], stirredBy: 'wind', fronts: 0.8, heeds: [{ of: 3, by: 0.6 }, { of: 7, by: 1.5 }] },
  ],
} as const satisfies WaterGrammar;

const LAGOON_SKIN = {
  blows: 0.4,
  layers: [
    { name: 'wave', like: 'the slow sway of a great basin', made: 'trains', metres: [3.2, 1.4], trains: 3, spreads: 1.6, crisp: 1, steep: [0.016, 0.03], stirredBy: 'wind' },
    { name: 'chop', like: 'small waves thrown back by the rim', made: 'trains', metres: [0.8, 0.34], trains: 4, spreads: 3.1, crisp: 1, steep: [0.016, 0.03], stirredBy: 'wind', heeds: [{ of: 1, by: 0.5 }] },
    { name: 'ripple', like: 'ripples over the small waves', made: 'trains', metres: [0.2, 0.07], trains: 4, spreads: 2, crisp: 1, steep: [0.008, 0.03], stirredBy: 'wind', heeds: [{ of: 1, by: 0.8 }] },
    { name: 'shiver', like: 'the fine lines that run before a ripple', made: 'trains', metres: [0.04, 0.02], trains: 3, spreads: 0.6, crisp: 0.8, steep: [0.002, 0.02], stirredBy: 'wind', fronts: 0.8 },
  ],
} as const satisfies WaterGrammar;

const running = (rests: number, runs: number) => ({
  blows: Math.PI / 2,
  layers: [
    { name: 'boil', like: 'water welling up from a rough bed', made: 'boils', metres: [1.7, 3.6], swirls: 0.35, steep: [0.05 * rests, 0.05 * runs], stirredBy: 'current', froths: 0.1 },
    { name: 'riffle', like: 'folds of the current between the boils', made: 'boils', metres: [0.9, 2.2], swirls: 0.5, steep: [0.04 * rests, 0.05 * runs], stirredBy: 'current', heeds: [{ of: 1, by: 0.5 }], froths: 0.22 },
    { name: 'ripple', like: 'ripples that the riffles wear', made: 'boils', metres: [0.48, 0.8], swirls: 0.9, warps: 0.06, steep: [0.05 * rests, 0.07 * runs], stirredBy: 'current', heeds: [{ of: 1, by: 0.7 }] },
    { name: 'chop', like: 'short creases where two ripples meet', made: 'boils', metres: [0.19, 0.3], swirls: 1.6, warps: 0.035, steep: [0.03 * rests, 0.06 * runs], stirredBy: 'current', heeds: [{ of: 1, by: 0.8 }, { of: 2, by: 0.5 }], froths: 0.16 },
    { name: 'shiver', like: 'fine lines held before every crease', made: 'trains', metres: [0.055, 0.019], trains: 4, spreads: 0.55, crisp: 0.8, steep: [0.012 * rests, 0.045 * runs], stirredBy: 'current', fronts: 0.7, heeds: [{ of: 2, by: 0.8 }] },
  ],
} as const satisfies WaterGrammar);

const RIVER_SKIN = running(0.7, 1.25);
const BROOK_SKIN = running(0.3, 1.05);

const POOL_SKIN = {
  blows: 0.9,
  layers: [
    { name: 'breath', like: 'a pool that breathes with the air of its cave', made: 'trains', metres: [2.6, 1.2], trains: 3, spreads: 3.1, crisp: 0.6, steep: [0.009, 0.012], stirredBy: 'wind' },
    { name: 'tremble', like: 'rings of drops that fell long ago', made: 'trains', metres: [0.4, 0.14], trains: 4, spreads: 3.1, crisp: 0.6, steep: [0.004, 0.006], stirredBy: 'wind', heeds: [{ of: 1, by: 0.8 }] },
    { name: 'shiver', like: 'a tremble too fine to see unless one kneels', made: 'trains', metres: [0.05, 0.03], trains: 3, spreads: 3.1, crisp: 0.6, steep: [0.0015, 0.004], stirredBy: 'wind', heeds: [{ of: 1, by: 0.8 }] },
  ],
} as const satisfies WaterGrammar;

const FILM_SKIN = {
  blows: 0.9,
  layers: [
    { name: 'breath', like: 'wind leaning on a finger of water', made: 'boils', metres: [6, 3.2], swirls: 0.2, drifts: 0.3, steep: [0.002, 0.004], stirredBy: 'wind' },
    { name: 'wrinkle', like: 'wrinkles that the wind draws and the salt stops', made: 'trains', metres: [0.11, 0.05], trains: 4, spreads: 0.8, crisp: 0.8, steep: [0, 0.007], stirredBy: 'wind', heeds: [{ of: 1, by: 2 }] },
    { name: 'shiver', like: 'the fine lines that run before a wrinkle', made: 'trains', metres: [0.03, 0.019], trains: 3, spreads: 0.5, crisp: 0.8, steep: [0, 0.006], stirredBy: 'wind', fronts: 0.6, heeds: [{ of: 2, by: 1.5 }] },
  ],
} as const satisfies WaterGrammar;

export const WATER_SKINS = {
  sea: SEA_SKIN,
  salt: FILM_SKIN,
  salar: FILM_SKIN,
  lagoon: LAGOON_SKIN,
  cavePool: POOL_SKIN,
  caveFilm: POOL_SKIN,
  river: RIVER_SKIN,
  brook: BROOK_SKIN,
} as const satisfies Record<string, WaterGrammar>;
