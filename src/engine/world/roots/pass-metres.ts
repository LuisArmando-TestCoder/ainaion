/** @central How the land of roots is measured at the pass into the caves. That land is written on the level of its rim, and the pass lies deep under it in a round world, so a metre of the plan is a little less than a metre there. The caves are written in true metres. Whatever has to fit the caves at the pass goes through here, or the two sides stand off each other by a hand's breadth. */
import { PLATEAU_BALL } from './salar.ts';
import type { Spot } from './root-plan.ts';

export function metresAtPass([x, y, z]: Spot): Spot {
  const sunk = (PLATEAU_BALL + y) / PLATEAU_BALL;
  const leans = PLATEAU_BALL / Math.hypot(PLATEAU_BALL, x, z);
  return [sunk * leans, 1, sunk * leans * leans];
}

export function inCaveMetres(pass: Spot, spot: Spot): Spot {
  const metres = metresAtPass(pass);
  return [(spot[0] - pass[0]) * metres[0], spot[1] - pass[1], (spot[2] - pass[2]) * metres[2]];
}

export function outOfCaveMetres(pass: Spot, fromDoor: Spot): Spot {
  const metres = metresAtPass(pass);
  return [pass[0] + fromDoor[0] / metres[0], pass[1] + fromDoor[1], pass[2] + fromDoor[2] / metres[2]];
}
