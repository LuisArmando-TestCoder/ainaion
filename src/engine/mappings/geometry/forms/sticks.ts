/** @central What sawn wood and rope are shaped like once weather, feet and hands have had them for years. Every height is in metres and only ever takes away, so a worn stick never grows out of the room the plain one has. `ofHalf` is the most a layer may take as a share of half the thinner side. */
import type { RopeForm, SawnForm } from '../sawn-form.ts';

export const WORN_STICK: SawnForm = {
  arris: { like: 'the edge of an old deck board, rounded by shoes and bitten where splinters went', stands: 0.0055, chips: 1.6, every: 0.11, ofHalf: 0.42 },
  wane: { like: 'the edge of a plank that follows its tree and not the ruler', stands: 0.011, every: 0.42, ofHalf: 0.16 },
  cup: { like: 'a board that dried faster on its sunny side', stands: 0.007, ofHalf: 0.3 },
  trod: { like: 'the hollow in the middle of a monastery step', stands: 0.014, ofHalf: 0.5 },
  frays: { like: 'the broken end of a grey plank', stands: 0.021, every: 0.045, ofHalf: 0.9 },
};

export const LAID_ROPE: RopeForm = { like: 'a hemp hawser of three strands', strands: 3, climbs: 0.78, cuts: 0.17 };
