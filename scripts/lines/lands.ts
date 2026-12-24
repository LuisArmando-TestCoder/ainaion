/** @central The ground, sea and sky of the pictures: round pieces of the real planet cut from its own height field where the menu would take you, with their relief drawn stronger, and the small signs a sky is told by. */
import { add, cross, normalize, scale, type Vec3 } from '../../src/engine/math/vec3.ts';
import { FIRST_HOME, isPlace, meadowHomeNear, nearestPlace, pastureOf, type Place, type Planet, buildPlanet, PLANET, surfaceRadius, TERRAIN, WORLD_SEED } from '../../src/engine/world/index.ts';
import { type Face, type Form, FRAMES, joined, listed, moving, round, strand, strandMoving, withCreases } from './form.ts';
import { ball } from './things.ts';

const TURN = 2 * Math.PI;
const planets = new Map<number, Planet>();

function planet(): Planet {
  if (!planets.has(WORLD_SEED)) planets.set(WORLD_SEED, buildPlanet(WORLD_SEED));
  return planets.get(WORLD_SEED)!;
}

export interface Ground {
  readonly form: Form;
  readonly heightAt: (x: number, z: number) => number;
}

interface Cut {
  readonly metres: number;
  readonly relief: number;
  readonly rings?: number;
  readonly most?: number;
  readonly shaped?: (x: number, z: number, height: number) => number;
}

export function wheel(rings: number): { readonly spots: readonly (readonly [x: number, z: number])[]; readonly faces: readonly Face[] } {
  const spots: (readonly [number, number])[] = [[0, 0]];
  const first = [0];
  for (let ring = 1; ring <= rings; ring++) {
    first.push(spots.length);
    for (let step = 0; step < ring * 6; step++) spots.push([(ring / rings) * Math.cos((TURN * step) / (ring * 6)), (ring / rings) * Math.sin((TURN * step) / (ring * 6))]);
  }
  const at = (ring: number, step: number): number => (ring === 0 ? 0 : first[ring]! + ((step + ring * 6) % (ring * 6)));
  const faces: Face[] = [];
  for (let ring = 1; ring <= rings; ring++) {
    for (let side = 0; side < 6; side++) {
      for (let step = 0; step < ring; step++) {
        faces.push([at(ring, side * ring + step), at(ring - 1, side * (ring - 1) + step), at(ring, side * ring + step + 1)]);
        if (step < ring - 1) faces.push([at(ring - 1, side * (ring - 1) + step), at(ring - 1, side * (ring - 1) + step + 1), at(ring, side * ring + step + 1)]);
      }
    }
  }
  return { spots, faces };
}

export function shapedGround(heightAt: (x: number, z: number) => number, rings = 5): Ground {
  const { spots, faces } = wheel(rings);
  const points = spots.map(([x, z]): Vec3 => [x, heightAt(x, z), z]);
  const rim = listed(rings * 6, (_, step) => points.length - rings * 6 + step);
  const base = Math.min(...points.map(([, y]) => y)) - 0.1;
  const skirt = strand(rim.map((corner): Vec3 => [points[corner]![0] * 0.97, base, points[corner]![2] * 0.97]), true);
  return { form: joined(withCreases({ frames: [points], faces, lines: [] }), skirt), heightAt };
}

export function groundAt(up: Vec3, { metres, relief, rings = 5, most = 0.34, shaped }: Cut): Ground {
  const east = normalize(cross([0.2, 1, 0.1], up));
  const north = cross(up, east);
  const raw = (x: number, z: number): number => surfaceRadius(planet(), normalize(add(scale(up, PLANET.radius), add(scale(east, x * metres), scale(north, z * metres)))));
  const middle = raw(0, 0);
  const tested = wheel(rings).spots.map(([x, z]) => raw(x, z) - middle);
  const mean = tested.reduce((sum, value) => sum + value, 0) / tested.length;
  const strongest = Math.max(1e-3, ...tested.map((value) => Math.abs(value - mean)));
  const gain = Math.min(relief / metres, most / strongest);
  const heightAt = (x: number, z: number): number => {
    const height = (raw(x, z) - middle - mean) * gain;
    return shaped ? shaped(x, z, height) : height;
  };
  return shapedGround(heightAt, rings);
}

const HOME: Vec3 = normalize(FIRST_HOME);
export const placeUp = (place: Place): Vec3 => nearestPlace(planet(), place, HOME, 1.2) ?? HOME;
export const meadowUp = (): Vec3 => meadowHomeNear(HOME, pastureOf(planet()));
export const isAt = (place: Place, up: Vec3): boolean => isPlace(planet(), place, up, 1.2);

export function globe(size = 1, splits = 2, relief = 0.09): Form {
  const bare = ball(1, 1, splits);
  const sea = PLANET.radius + TERRAIN.seaLevel;
  const heights = bare.frames[0]!.map((point) => Math.max(0, surfaceRadius(planet(), normalize(point)) - sea));
  const highest = Math.max(...heights);
  return { ...bare, frames: [bare.frames[0]!.map((point, index) => scale(normalize(point), size * (1 + (relief * heights[index]!) / highest)))] };
}

const LEAST_COAST = 9;

export function coasts(size = 1, steps = 36): Form {
  const sea = PLANET.radius + TERRAIN.seaLevel;
  const at = (row: number, column: number): Vec3 => {
    const [down, across] = [(Math.PI * row) / steps, (TURN * column) / (steps * 2)];
    return [Math.sin(down) * Math.cos(across), Math.cos(down), Math.sin(down) * Math.sin(across)];
  };
  const heights = listed(steps + 1, (_, row) => listed(steps * 2, (_, column) => surfaceRadius(planet(), at(row, column)) - sea));
  const spots = new Map<string, Vec3>();
  const beside = new Map<string, string[]>();
  for (let row = 1; row < steps - 1; row++) {
    for (let column = 0; column < steps * 2; column++) {
      const corners = [[row, column], [row, column + 1], [row + 1, column + 1], [row + 1, column]].map(([r, c]) => [r!, c! % (steps * 2)] as const);
      const crossed = corners.flatMap((corner, index) => {
        const next = corners[(index + 1) % 4]!;
        const [here, there] = [heights[corner[0]]![corner[1]]!, heights[next[0]]![next[1]]!];
        if (here > 0 === there > 0) return [];
        const key = [corner.join(), next.join()].sort().join(' ');
        const share = here / (here - there);
        spots.set(key, scale(normalize(add(scale(at(...corner), 1 - share), scale(at(...next), share))), size));
        return [key];
      });
      if (crossed.length !== 2) continue;
      crossed.forEach((key, index) => beside.set(key, [...(beside.get(key) ?? []), crossed[1 - index]!]));
    }
  }
  const seen = new Set<string>();
  const shores = [...beside.keys()].map((start) => {
    const shore: string[] = [];
    for (let next: string | undefined = start; next && !seen.has(next); next = beside.get(next)!.find((key) => !seen.has(key))) {
      seen.add(next);
      shore.push(next);
    }
    return shore;
  });
  return joined(...shores.filter(({ length }) => length >= LEAST_COAST).map((shore) => strand(shore.map((key) => spots.get(key)!), beside.get(shore[0]!)!.includes(shore.at(-1)!))));
}

export function sea({ rings = 5, tall = 0.07, level = 0 } = {}): Form {
  const { spots, faces } = wheel(rings);
  const heightAt = (x: number, z: number, share: number): number => level + tall * (Math.sin(TURN * (share + 0.9 * x + 0.35 * z)) + 0.6 * Math.sin(TURN * (share - 0.5 * x + 1.05 * z) + 1.3) + 0.35 * Math.sin(TURN * (2 * share + 1.4 * z - 0.6 * x)));
  return { ...withCreases({ frames: [spots.map(([x, z]): Vec3 => [x, 0, z])], faces, lines: [] }), frames: round((share) => spots.map(([x, z]): Vec3 => [x, heightAt(x, z, share), z])) };
}

export const circle = (at: Vec3, size: number, steps = 28, axis: 'y' | 'z' = 'z'): Form => strand(listed(steps, (_, step): Vec3 => {
  const [across, along] = [size * Math.cos((TURN * step) / steps), size * Math.sin((TURN * step) / steps)];
  return axis === 'z' ? [at[0] + across, at[1] + along, at[2]] : [at[0] + across, at[1], at[2] + along];
}), true);

export function sun(at: Vec3, size: number, { rays = 10, from = 1.35, to = 1.9, only = (turn: number): boolean => Number.isFinite(turn) } = {}): Form {
  const beams = listed(rays, (_, index) => (TURN * index) / rays).filter(only).map((turn, index) => strandMoving((share) => {
    const reach = to + 0.16 * Math.sin(TURN * share + index * 2.4);
    return [from, reach].map((far): Vec3 => [at[0] + size * far * Math.cos(turn), at[1] + size * far * Math.sin(turn), at[2]]);
  }));
  return joined(moving(ball(size), () => (point) => add(point, at), 1), ...beams);
}

export function moon(at: Vec3, size: number): Form {
  const outer = listed(17, (share): Vec3 => [Math.cos(TURN * (0.18 + 0.64 * share)), Math.sin(TURN * (0.18 + 0.64 * share)), 0]);
  const [tip, end] = [outer[0]!, outer[outer.length - 1]!];
  const inner = listed(13, (share): Vec3 => [end[0] + (tip[0] - end[0]) * share - 0.36 * Math.sin(Math.PI * share), end[1] + (tip[1] - end[1]) * share, 0]);
  return strand([...outer, ...inner.slice(1, -1)].map((point) => add(at, scale(point, size))), true);
}

export function star(at: Vec3, size: number, phase = 0): Form {
  const spoke = (turn: number): Form => strandMoving((share) => {
    const reach = size * (0.62 + 0.38 * Math.sin(TURN * (share + phase)));
    return [-1, 1].map((side): Vec3 => add(at, [side * reach * Math.cos(turn), side * reach * Math.sin(turn), 0]));
  });
  return joined(spoke(0), spoke(Math.PI / 2), strandMoving((share) => [-1, 1].map((side): Vec3 => add(at, [0, 0, side * size * (0.62 + 0.38 * Math.sin(TURN * (share + phase)))]))));
}

const CLEARED = FRAMES - 1;
const passing = (share: number, phase: number): number => ((Math.round(share * FRAMES) + phase) % FRAMES) / CLEARED;

export function streak(path: (share: number) => Vec3, phase = 0, long = 0.4, steps = 6): Form {
  return strandMoving((share) => {
    const head = passing(share, phase) * (1 + long);
    return listed(steps, (step) => path(Math.min(1, Math.max(0, head - long * (1 - step)))));
  });
}

const FLAKE: readonly Vec3[] = [[0.8, 0.45, 0.4], [-0.75, 0.5, 0.45], [0.1, 0.5, -0.86]];

export function falling(count: number, tall: number, wide: number, size: number): Form {
  return joined(...listed(count, (_, index) => {
    const [turn, out] = [index * 2.39996, wide * Math.sqrt((index + 0.5) / count)];
    return {
      faces: [],
      lines: [[0, 1], [2, 3], [4, 5]],
      frames: round((share) => {
        const fallen = passing(share, index * 5);
        const shown = size * Math.sqrt(Math.max(0, Math.sin(Math.PI * fallen)));
        const at: Vec3 = [out * Math.cos(turn) + 0.06 * Math.sin(TURN * fallen + index), tall * (1 - fallen), out * Math.sin(turn)];
        return [0, 1, 2].flatMap((arm) => [1, -1].map((side): Vec3 => add(at, scale(FLAKE[arm]!, side * shown))));
      }),
    } satisfies Form;
  }));
}

export function spreading(at: Vec3, from: number, to: number, phase: number, middle: number, open = 0.75): Form {
  return strandMoving((share) => {
    const gone = passing(share, phase);
    const [size, wide] = [from + (to - from) * gone, open * Math.sqrt(Math.max(0, Math.sin(Math.PI * gone)))];
    return listed(12, (along): Vec3 => {
      const turn = middle + wide * (2 * along - 1);
      return add(at, [size * Math.cos(turn), size * Math.sin(turn), 0]);
    });
  });
}
