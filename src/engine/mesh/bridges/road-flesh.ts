/** @central The flagstones of a road for feet and hands (collision/mesh-tops.ts): each stretch is made by the function that draws it, and answers how high its stones stand. Between two stones the lawn answers, so a foot finds the edge of each. `layRoadsPatiently` takes the same lines the picture is laid on and prepares one stretch after another; whoever comes sooner has the stretch under their feet made at once. */
import { add, cross, distanceBetween, dot, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { Patient } from '../../math/patience.ts';
import { once } from '../../math/made-once.ts';
import { meshTops } from '../../mappings/collision/index.ts';
import { type BridgeGround, NO_BRIDGES } from '../../world/bridges/index.ts';
import { WORK_VERTEX_FLOATS } from '../work-shapes.ts';
import { ROAD, roadPiece, type Roads, type SeededStretch, stretchesOf } from './road.ts';

export interface RoadFlesh {
  readonly ground: BridgeGround;
  readonly layRoadsPatiently: (roads: Roads) => Patient<void>;
}

interface Stretched {
  readonly up: Vec3;
  readonly least: number;
  readonly topOver: () => (direction: Vec3) => number;
}

const SETTLES = 2;

function standing(line: readonly Vec3[], stretch: SeededStretch): (direction: Vec3) => number {
  const { mesh, foot, ahead } = roadPiece(line, stretch, stretch.seed);
  const up = normalize(foot);
  const aside = cross(ahead, up);
  const corners = Array.from({ length: mesh.length / WORK_VERTEX_FLOATS }, (_, nth) => [...mesh.subarray(nth * WORK_VERTEX_FLOATS, nth * WORK_VERTEX_FLOATS + 3)] as unknown as Vec3);
  const topOver = meshTops(corners);
  return (direction) => {
    let radius = length(foot);
    for (let settles = 0; settles < SETTLES; settles++) {
      const away = sub(scale(direction, radius), foot);
      const [x, z] = [dot(away, ahead), dot(away, aside)];
      const high = topOver(x, z);
      if (high === -Infinity) return high;
      radius = length(add(foot, add(scale(ahead, x), add(scale(up, high), scale(aside, z)))));
    }
    return radius;
  };
}

function stretched(line: readonly Vec3[], stretch: SeededStretch): Stretched {
  const steps = line.slice(stretch.from, stretch.to + 1);
  const middle = steps[Math.floor(steps.length / 2)]!;
  const reach = Math.max(...steps.map((at) => distanceBetween(at, middle))) + ROAD.wide;
  return { up: normalize(middle), least: 1 - (reach / length(middle)) ** 2 / 2, topOver: once(() => standing(line, stretch)) };
}

export function createRoadFlesh(seed: number): RoadFlesh {
  let stretches: readonly Stretched[] = [];
  const topAt = (direction: Vec3): number => {
    const way = normalize(direction);
    return stretches.reduce((top, { up, least, topOver }) => (dot(up, way) > least ? Math.max(top, topOver()(way)) : top), -Infinity);
  };
  const holds = (point: Vec3): boolean => {
    const [high, top] = [length(point), topAt(point)];
    return high < top && high > top - ROAD.buried;
  };
  return {
    ground: {
      ...NO_BRIDGES,
      topUnder: (direction, from, reach) => {
        const top = topAt(direction);
        return top <= from + reach ? top : -Infinity;
      },
      holds,
      touches: holds,
    },
    *layRoadsPatiently(roads) {
      stretches = roads.flatMap((line, nth) => stretchesOf(line, seed, nth).map((stretch) => stretched(line, stretch)));
      for (const { topOver } of stretches) {
        yield;
        topOver();
      }
    },
  };
}
