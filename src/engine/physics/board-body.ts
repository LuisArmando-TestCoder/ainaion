/** @central What a foot or a hand meets of the hoverboard: the planks, the two caps that turn up and the lodestones, each the very size world/hoverboard.ts gives the mesh. `topAt` is the deck under a sole, so nobody stands through a cap, and `onItsSkin` the place where a hand that takes an edge comes to lie. */
import { boxOf, cutPostOf, type LayeredBody, metTowards, placed, postOf, together } from '../mappings/collision/index.ts';
import type { Plank } from '../anim/riding-poses.ts';
import { add, distanceBetween, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { CAP_RINGS, HOVERBOARD, NOZZLE_BARREL } from '../world/hoverboard.ts';

const { long, wide, plank, stones, nozzle } = HOVERBOARD;
const ENDS = [1, -1] as const;
const ABOVE = 0.2;

const planks = [-1, 0, 1].map((place) => boxOf([place * plank.apart, -plank.half[1], 0], [...plank.half], 0.004));
const cap = (end: number): readonly LayeredBody[] => CAP_RINGS.slice(1).map((ring, before) => {
  const last = CAP_RINGS[before]!;
  const [from, to]: readonly Vec3[] = [last, ring].map(({ high, out }): Vec3 => [0, high, end * out]);
  const ahead = normalize(sub(to!, from!));
  const up: Vec3 = scale([0, ahead[2], -ahead[1]], end);
  return placed(boxOf([0, 0, 0], [distanceBetween(from!, to!) / 2, last.tall, (last.wide + ring.wide) / 2], 0.004), { at: scale(add(from!, to!), 0.5), ahead, up, size: 1 });
});
const stone = (end: number): LayeredBody => postOf([0, stones.under + 0.02, end * stones.at], [0, -0.03, end * stones.at], stones.radius * 0.35);

const jetNozzle: LayeredBody = cutPostOf([0, nozzle.at[1], nozzle.at[2] + nozzle.long], [...nozzle.at], Math.max(...NOZZLE_BARREL.map(({ radius }) => radius)));

export const hoverboardBody: LayeredBody = together([...planks, ...ENDS.flatMap(cap), ...ENDS.map(stone), jetNozzle]);

function onItsSkin(at: Vec3): Vec3 {
  const outward = normalize([Math.sign(at[0]), 0, at[0] === 0 ? Math.sign(at[2]) : 0]);
  return add(at, scale(outward, -hoverboardBody.outside(at, long)));
}

export const UNDER_THE_FEET: Plank = {
  long,
  wide,
  onItsSkin,
  topAt: (across, out) => ABOVE - (metTowards(hoverboardBody, [across, ABOVE, out], [0, -1, 0], ABOVE * 2) ?? ABOVE),
};
