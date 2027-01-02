/** @central The road to a great bridge: flat stones pressed into the lawn along its line, each a little turned and none of them alike, so the grass stands between them. Here and there one is missing, but never within ROAD.whole steps of either end, where the road has to be seen to arrive. From near a stone has the worn outline and the round rim of one that was trodden for ages (`ROAD.worn`); from where its rim is lost in a pixel it is a plain block. */
import { add, cross, dot, normalize, scale, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';
import { diceOf } from '../../world/sanctuary-plan.ts';
import { chanceOf } from '../../mappings/geometry/index.ts';
import { block, finished, type Paint, type Place, quad, triangle, WORK_PAINT, type Works } from '../work-shapes.ts';

export const ROAD = { stones: 3, wide: 2.5, half: [0.3, 0.52], stands: 0.05, stretch: 24, buried: 0.45, frays: 0.14, whole: 8, shade: [0.28, 0.48], worn: { corners: 9, strays: 0.16, rounds: 0.035, dished: 0.012, squares: 3.2 } } as const;

export interface RoadPiece {
  readonly mesh: Float32Array<ArrayBuffer>;
  readonly foot: Vec3;
  readonly ahead: Vec3;
}

interface Flag {
  readonly half: readonly [number, number];
  readonly stands: number;
  readonly own: number;
  readonly paint: Paint;
}

const TURN = 2 * Math.PI;

function wornFlag(works: Works, place: Place, { half: [long, wide], stands, own, paint }: Flag): void {
  const { corners, strays, rounds, dished, squares } = ROAD.worn;
  const rim = Array.from({ length: corners }, (_, nth): readonly [number, number] => {
    const turn = ((nth + 0.6 * (chanceOf(own, nth) - 0.5)) / corners) * TURN;
    const [x, z] = [Math.cos(turn), Math.sin(turn)];
    const out = (1 - strays * chanceOf(own, nth, 5)) / (Math.abs(x) ** squares + Math.abs(z) ** squares) ** (1 / squares);
    return [x * long * out, z * wide * out];
  });
  const ring = (inset: number, height: number): readonly Vec3[] => rim.map(([x, z]) => {
    const kept = 1 - inset / Math.hypot(x, z);
    return place(x * kept, height, z * kept);
  });
  const levels = [ring(0, -ROAD.buried / 3), ring(0, stands - rounds), ring(rounds * 0.4, stands - rounds * 0.25), ring(rounds * 1.3, stands)];
  const middle = place(0, stands - dished, 0);
  const up = normalize(sub(place(0, 1, 0), place(0, 0, 0)));
  const way = sub(place(1, 0, 0), place(0, 0, 0));
  levels.slice(1).forEach((over, level) => over.forEach((corner, nth) => {
    const after = (nth + 1) % corners;
    const outward = sub(scale(add(corner, over[after]!), 0.5), middle);
    quad(works, [levels[level]![nth]!, levels[level]![after]!, over[after]!, corner], paint, 'stone', add(outward, scale(up, 0.1)), way);
  }));
  const top = levels.at(-1)!;
  top.forEach((corner, nth) => triangle(works, [middle, corner, top[(nth + 1) % corners]!], paint, 'stone', up, way));
}

export interface RoadStretch {
  readonly from: number;
  readonly to: number;
}

export type Roads = readonly (readonly Vec3[])[];

export interface SeededStretch extends RoadStretch {
  readonly seed: number;
}

export const stretchesOf = (line: readonly Vec3[], seed: number, road: number): readonly SeededStretch[] =>
  Array.from({ length: Math.ceil((line.length - 1) / ROAD.stretch) }, (_, nth) => ({ from: nth * ROAD.stretch, to: (nth + 1) * ROAD.stretch, seed: seed + 100 * road + nth }));

export function roadPiece(road: readonly Vec3[], { from: first, to: last }: RoadStretch, seed: number, isWorn = true): RoadPiece {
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
      const flag: Flag = { half: [least + (most - least) * dice(), least + (most - least) * dice()], stands: ROAD.stands * (0.5 + dice()), own: chanceOf(seed, index, stone), paint: WORK_PAINT.paving.map((value) => value * shade) as unknown as Paint };
      if (isWorn) wornFlag(works, place, flag);
      else block(works, place, { at: [0, -ROAD.buried, 0], half: flag.half, tall: ROAD.buried + flag.stands, leans: ROAD.worn.rounds }, flag.paint, 'stone');
    });
  });
  return { mesh: finished(works), foot, ahead };
}
