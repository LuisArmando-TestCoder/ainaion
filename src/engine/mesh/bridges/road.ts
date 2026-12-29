/** @central The road to a great bridge: flat stones pressed into the lawn along its line, each a little turned and none of them alike, so the grass stands between them. Here and there one is missing, but never within ROAD.whole steps of either end, where the road has to be seen to arrive. */
import { add, cross, dot, normalize, scale, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';
import { diceOf } from '../../world/sanctuary-plan.ts';
import { block, finished, type Paint, type Place, WORK_PAINT, type Works } from '../work-shapes.ts';

export const ROAD = { stones: 3, wide: 2.5, half: [0.3, 0.52], stands: 0.05, buried: 0.45, frays: 0.14, whole: 8, shade: [0.28, 0.48] } as const;

export interface RoadPiece {
  readonly mesh: Float32Array<ArrayBuffer>;
  readonly foot: Vec3;
  readonly ahead: Vec3;
}

export interface RoadStretch {
  readonly from: number;
  readonly to: number;
}

export function roadPiece(road: readonly Vec3[], { from: first, to: last }: RoadStretch, seed: number): RoadPiece {
  const line = road.slice(first, last + 1);
  const isWhole = (step: number): boolean => Math.min(first + step, road.length - 2 - first - step) < ROAD.whole;
  const works: Works = { data: [] };
  const dice = diceOf(seed, line.length);
  const foot = line[Math.floor(line.length / 2)]!;
  const up = normalize(foot);
  const ahead = normalize(tangentPart(sub(line.at(-1)!, line[0]!), up));
  const aside = cross(ahead, up);
  const localOf = (world: Vec3): Vec3 => {
    const away = sub(world, foot);
    return [dot(away, ahead), dot(away, up), dot(away, aside)];
  };
  line.slice(1).forEach((to, index) => {
    const from = line[index]!;
    const along = normalize(sub(to, from));
    const beside = normalize(cross(along, normalize(to)));
    Array.from({ length: ROAD.stones }, (_, stone) => stone).filter(() => dice() > ROAD.frays || isWhole(index)).forEach((stone) => {
      const aim = ((stone + 0.5) / ROAD.stones - 0.5) * ROAD.wide * 2 * (0.94 + 0.12 * dice()) * 0.6;
      const at = add(add(from, scale(along, (stone % 2) * 0.45 + 0.2 * dice())), scale(beside, aim));
      const turn = 0.5 * (dice() - 0.5);
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      const place: Place = (x, y, z) => localOf(add(add(at, scale(normalize(at), y)), add(scale(along, x * cos - z * sin), scale(beside, x * sin + z * cos))));
      const [least, most] = ROAD.half;
      const shade = ROAD.shade[0] + (ROAD.shade[1] - ROAD.shade[0]) * dice();
      block(works, place, { at: [0, -ROAD.buried, 0], half: [least + (most - least) * dice(), least + (most - least) * dice()], tall: ROAD.buried + ROAD.stands * (0.5 + dice()), leans: 0.03 }, WORK_PAINT.paving.map((value) => value * shade) as unknown as Paint, 'stone');
    });
  });
  return { mesh: finished(works), foot, ahead };
}
