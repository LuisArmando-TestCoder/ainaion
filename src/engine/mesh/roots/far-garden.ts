/** @central What grows round the tree of light, built in the workshop of the jungle plants as one body: the lotuses on the lake. The tree itself is grown in light-tree-body.ts and the crystals stand with all others in mesh/crystal. Each is told apart by its matter: petal is lotus and moss is a lotus pad. All of it is told from the foot of the tree, and `ball` holds all of it. */
import { add, cross, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { farFloor } from '../../world/roots/far-cave.ts';
import { LIGHT_TREE, type Lotus, lotuses } from '../../world/roots/light-tree.ts';
import type { UprightBall } from '../measured.ts';
import { bodyBall } from './jungle-grown.ts';
import { between, type Body, createBody, type PlantBody, roundAt } from './plant-body.ts';

export const FAR_GARDEN = {
  lotus: { rings: [{ petals: 8, lifts: 0.35, reach: 1 }, { petals: 7, lifts: 0.85, reach: 0.8 }, { petals: 5, lifts: 1.6, reach: 0.55 }], petal: { long: 0.62, wide: 0.3, foot: 0.05, fullest: 0.95, arches: 0.07, cups: 0.3, reaches: [0, 0.14, 0.32, 0.52, 0.7, 0.84, 0.94, 1], asides: [-1, 0, 1] }, floats: 0.05 },
  pad: { corners: 28, wide: 1.35, floats: 0.02, notch: 0.16, rings: [0.004, 0.6, 0.9, 1], lifts: [0.012, 0, 0.006, 0.05], waves: 0.03 },
} as const;

const FOOT: Vec3 = [LIGHT_TREE.at[0], LIGHT_TREE.foot, LIGHT_TREE.at[1]];
export const lakeBedAt = (x: number, z: number): number => farFloor(x + FOOT[0], z + FOOT[2]) - FOOT[1];
const fromFoot = (spot: Vec3): Vec3 => sub(spot, FOOT);

function growPad(body: Body, middle: Vec3, radius: number, turn: number): void {
  const { corners, notch, rings, lifts, waves } = FAR_GARDEN.pad;
  const chance = (turn / (2 * Math.PI)) % 1;
  const offsets = rings.map((reach, ring) =>
    Array.from({ length: corners + 1 }, (_, corner): Vec3 => {
      const share = corner / corners;
      const way = turn + notch * 0.5 + share * (2 * Math.PI - notch);
      const wavy = 1 + waves * reach * Math.sin(way * 5 + turn * 3);
      return roundAt(way, radius * reach * wavy, radius * (lifts[ring]! + waves * reach ** 4 * Math.sin(way * 3 + turn)));
    }),
  );
  body.sheet(middle, offsets, rings, { matter: 'leaf', shade: chance, glow: 0.35 });
}

interface LotusPetal {
  readonly foot: Vec3;
  readonly along: Vec3;
  readonly normal: Vec3;
  readonly long: number;
  readonly wide: number;
  readonly shade: number;
  readonly glow: number;
}

const petalWidth = (reach: number): number => {
  const { foot, fullest } = FAR_GARDEN.lotus.petal;
  return Math.sin(Math.PI * (foot + (1 - foot) * reach ** fullest));
};

function growPetal(body: Body, { foot, along, normal, long, wide, shade, glow }: LotusPetal): void {
  const { arches, cups, reaches, asides } = FAR_GARDEN.lotus.petal;
  const side = normalize(cross(along, normal));
  const offsets = reaches.map((reach) => {
    const half = (wide / 2) * petalWidth(reach);
    return asides.map((aside) => add(add(scale(along, long * reach), scale(side, half * aside)), scale(normal, half * cups * aside * aside - long * arches * 4 * reach * (1 - reach))));
  });
  body.sheet(foot, offsets, reaches, (reach) => ({ matter: 'petal', shade, glow: between([glow, 1], reach ** 3) }), asides);
}

function growLotus(body: Body, { at: floats, wide, turn }: Lotus): void {
  const at = fromFoot(floats);
  const { lotus: { rings, petal: shape, floats: over }, pad } = FAR_GARDEN;
  const heart = add(at, [0, over, 0]);
  rings.forEach(({ petals, lifts, reach }, ring) => {
    for (let petal = 0; petal < petals; petal++) {
      const along = normalize(roundAt(turn + ring * 0.5 + (petal / petals) * 2 * Math.PI, 1, lifts));
      const normal = normalize([-along[0] * lifts, 1, -along[2] * lifts]);
      growPetal(body, { foot: heart, along, normal, long: wide * reach * shape.long, wide: wide * shape.wide, shade: 0.35 + 0.3 * ring, glow: 0.4 + 0.3 * ring });
    }
  });
  growPad(body, add(at, add(roundAt(turn + 2, wide * 0.9, 0), [0, pad.floats, 0])), wide * pad.wide * 0.5, turn);
}

export interface FarGarden {
  readonly body: PlantBody;
  readonly ball: UprightBall;
}

export function growFarGarden(): FarGarden {
  const body = createBody();
  lotuses().forEach((lotus) => growLotus(body, lotus));
  const grown = body.packed();
  return { body: grown, ball: bodyBall([grown]) };
}
