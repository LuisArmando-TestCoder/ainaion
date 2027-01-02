/** @central What sawn wood and rope are shaped like once weather, feet and hands have had them for years. Every height is in metres and only ever takes away, so a worn stick never grows out of the room the plain one has. `ofHalf` is the most a layer may take as a share of half the thinner side. */
import type { RopeForm, SawnForm } from '../sawn-form.ts';

export const WORN_STICK: SawnForm = {
  arris: { like: 'the edge of an old deck board, rounded by shoes and bitten where splinters went', stands: 0.0055, chips: 1.6, every: 0.11, ofHalf: 0.42 },
  wane: { like: 'the edge of a plank that follows its tree and not the ruler', stands: 0.011, every: 0.42, ofHalf: 0.16 },
  cup: { like: 'a board that dried faster on its sunny side', stands: 0.007, ofHalf: 0.3 },
  trod: { like: 'the hollow in the middle of a monastery step', stands: 0.014, ofHalf: 0.5 },
  frays: { like: 'the broken end of a grey plank', stands: 0.021, every: 0.045, ofHalf: 0.9 },
};

export const HEWN_STICK: SawnForm = {
  arris: { like: 'the edge of a barn beam, squared with an axe', stands: 0.016, chips: 1.1, every: 0.19, ofHalf: 0.3 },
  wane: { like: 'the side of a beam that keeps the swing of the adze', stands: 0.012, every: 0.34, ofHalf: 0.14 },
  cup: { like: 'a beam that sank a little between its ends', stands: 0.004, ofHalf: 0.05 },
  trod: { like: 'the hollow in the middle of a monastery step', stands: 0.01, ofHalf: 0.2 },
  frays: { like: 'an end that sits whole in its joint', stands: 0, every: 0.05, ofHalf: 0 },
};

export const JOINED_STICK: SawnForm = {
  arris: { like: 'the edge of a table, planed once and rubbed by sleeves since', stands: 0.009, chips: 0.5, every: 0.16, ofHalf: 0.36 },
  wane: { like: 'a leg that the plane did not take quite straight', stands: 0.0016, every: 0.5, ofHalf: 0.06 },
  cup: { like: 'a table top that moved with the winters', stands: 0.0015, ofHalf: 0.08 },
  trod: { like: 'the hollow in the middle of a wooden stair', stands: 0.011, ofHalf: 0.5 },
  frays: { like: 'an end that sits whole in its joint', stands: 0, every: 0.05, ofHalf: 0 },
};

export const LAID_ROPE: RopeForm = { like: 'a hemp hawser of three strands', strands: 3, climbs: 0.78, cuts: 0.17 };
