/** @central What grows and shines round the tree of light, built in the workshop of the jungle plants as one body: the tree itself and the lotuses on the lake. Its crystals stand with all others in mesh/crystal. Each is told apart by its matter: bark and leaf are the tree, petal is lotus and moss is a lotus pad. All of it is told from the foot of the tree, and `ball` holds all of it. */
import { add, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { farFloor } from '../../world/roots/far-cave.ts';
import { LIGHT_TREE, lightTreePlan, type Lotus, lotuses } from '../../world/roots/light-tree.ts';
import type { UprightBall } from '../measured.ts';
import { bodyBall } from './jungle-grown.ts';
import { type Body, createBody, type PlantBody, roundAt } from './plant-body.ts';
import { growCrown } from './tree-dress.ts';
import { coverLimbs, growLimbs } from './tree-limbs.ts';
import { growFoot, trunkOf } from './tree-trunk.ts';

export const FAR_GARDEN = {
  lotus: { rings: [{ petals: 8, lifts: 0.35, reach: 1 }, { petals: 7, lifts: 0.85, reach: 0.8 }, { petals: 5, lifts: 1.6, reach: 0.55 }], petal: [0.62, 0.3], floats: 0.05 },
  pad: { corners: 9, wide: 1.35, floats: 0.02 },
} as const;

const FOOT: Vec3 = [LIGHT_TREE.at[0], LIGHT_TREE.foot, LIGHT_TREE.at[1]];
export const lakeBedAt = (x: number, z: number): number => farFloor(x + FOOT[0], z + FOOT[2]) - FOOT[1];
const fromFoot = (spot: Vec3): Vec3 => sub(spot, FOOT);

function growLotus(body: Body, { at: floats, wide, turn }: Lotus): void {
  const at = fromFoot(floats);
  const { lotus: { rings, petal: [long, broad], floats: over }, pad } = FAR_GARDEN;
  const heart = add(at, [0, over, 0]);
  rings.forEach(({ petals, lifts, reach }, ring) => {
    for (let petal = 0; petal < petals; petal++) {
      const toward = normalize(roundAt(turn + ring * 0.5 + (petal / petals) * 2 * Math.PI, 1, lifts));
      const normal = normalize([-toward[0] * lifts, 1, -toward[2] * lifts]);
      body.leaf({ at: add(heart, scale(toward, wide * reach * long * 0.5)), along: toward, normal, long: wide * reach * long, wide: wide * broad, paint: { matter: 'petal', shade: 0.35 + 0.3 * ring, glow: 0.4 + 0.3 * ring }, tipGlow: 1, isPointed: true });
    }
  });
  const middle = add(at, add(roundAt(turn + 2, wide * 0.9, 0), [0, pad.floats, 0]));
  const rim = Array.from({ length: pad.corners }, (_, corner) => add(middle, roundAt(turn + (corner / pad.corners) * 2 * Math.PI, wide * pad.wide * 0.5, 0)));
  body.fan(middle, rim, [0, 1, 0], { matter: 'moss', shade: 0.4, glow: 0.2 }, { matter: 'moss', shade: 0.9, glow: 0.5 });
}

export interface FarGarden {
  readonly body: PlantBody;
  readonly ball: UprightBall;
}

export function growFarGarden(): FarGarden {
  const body = createBody();
  const limbs = growLimbs(lightTreePlan, trunkOf(lightTreePlan));
  growFoot(body, lightTreePlan, 'spare', lakeBedAt);
  coverLimbs(body, limbs, 'spare');
  growCrown(body, lightTreePlan, limbs, 'whole');
  lotuses().forEach((lotus) => growLotus(body, lotus));
  const grown = body.packed();
  return { body: grown, ball: bodyBall([grown]) };
}
