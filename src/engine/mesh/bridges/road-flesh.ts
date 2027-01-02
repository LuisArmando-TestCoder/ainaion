/** @central The flagstones of a road for feet and hands (collision/mesh-tops.ts): each stretch is made by the function that draws it, and answers how high its stones stand. Between two stones the lawn answers, so a foot finds the edge of each. `layRoadsPatiently` takes the same lines the picture is laid on and prepares one stretch after another; whoever comes sooner has the stretch under their feet made at once. */
import { cross, distanceBetween, dot, length, normalize, type Vec3 } from '../../math/vec3.ts';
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

interface Flagged {
  readonly topOver: (direction: Vec3) => number;
  readonly holds: (point: Vec3) => boolean;
}

interface Stretched {
  readonly up: Vec3;
  readonly least: number;
  readonly laid: () => Flagged;
}

function flagged(line: readonly Vec3[], stretch: SeededStretch): Flagged {
  const { mesh, foot, ahead } = roadPiece(line, stretch, stretch.seed);
  const up = normalize(foot);
  const aside = cross(ahead, up);
  const [level, fromAhead, fromAside] = [length(foot), dot(foot, ahead), dot(foot, aside)];
  const corners = Array.from({ length: mesh.length / WORK_VERTEX_FLOATS }, (_, nth) => [...mesh.subarray(nth * WORK_VERTEX_FLOATS, nth * WORK_VERTEX_FLOATS + 3)] as unknown as Vec3);
  const topAt = meshTops(corners);
  return {
    topOver: (direction) => {
      const [onAhead, onUp, onAside] = [dot(direction, ahead), dot(direction, up), dot(direction, aside)];
      const first = topAt(level * onAhead - fromAhead, level * onAside - fromAside);
      if (first === -Infinity) return first;
      const radius = (level + first) / onUp;
      return (level + topAt(radius * onAhead - fromAhead, radius * onAside - fromAside)) / onUp;
    },
    holds: (point) => {
      const over = topAt(dot(point, ahead) - fromAhead, dot(point, aside) - fromAside) + level - dot(point, up);
      return over > 0 && over < ROAD.buried;
    },
  };
}

function stretched(line: readonly Vec3[], stretch: SeededStretch): Stretched {
  const steps = line.slice(stretch.from, stretch.to + 1);
  const middle = steps[Math.floor(steps.length / 2)]!;
  const reach = Math.max(...steps.map((at) => distanceBetween(at, middle))) + ROAD.wide;
  return { up: normalize(middle), least: 1 - (reach / length(middle)) ** 2 / 2, laid: once(() => flagged(line, stretch)) };
}

export function createRoadFlesh(seed: number): RoadFlesh {
  let stretches: readonly Stretched[] = [];
  const isOn = ({ up, least }: Stretched, place: Vec3, high: number): boolean => dot(up, place) > least * high;
  const holds = (point: Vec3): boolean => {
    const high = length(point);
    return stretches.some((each) => isOn(each, point, high) && each.laid().holds(point));
  };
  return {
    ground: {
      ...NO_BRIDGES,
      topUnder: (direction, from, reach) => {
        const way = normalize(direction);
        return stretches.reduce((highest, each) => {
          const top = isOn(each, way, 1) ? each.laid().topOver(way) : -Infinity;
          return top <= from + reach ? Math.max(highest, top) : highest;
        }, -Infinity);
      },
      holds,
      touches: holds,
    },
    *layRoadsPatiently(roads) {
      stretches = roads.flatMap((line, nth) => stretchesOf(line, seed, nth).map((stretch) => stretched(line, stretch)));
      for (const { laid } of stretches) {
        yield;
        laid();
      }
    },
  };
}
